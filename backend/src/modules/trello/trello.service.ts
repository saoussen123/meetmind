import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Not, Repository } from 'typeorm';
import {
  implausibleDueDate,
  localDay,
  meetingReferenceDay,
} from '../../common/dates';
import { Meeting } from '../meetings/meeting.entity';
import { APPROVED_TASK_STATUSES, Task } from '../tasks/task.entity';
import { toView, type TaskView } from '../tasks/tasks.service';
import {
  decryptToken,
  encryptToken,
  parseEncryptionKey,
} from './trello-crypto';
import { dueToIso } from './trello-dates';
import { TrelloConnection } from './trello-connection.entity';
import { WorkspaceTrelloTarget } from './workspace-trello-target.entity';
import {
  BOARD_NAME_MAX_LENGTH,
  TRELLO_DEFAULT_LISTS,
  TRELLO_TARGET_LIST,
} from './trello.constants';
import type { TrelloTargetDto } from './dto/trello-target.dto';

export const TRELLO_API = 'https://api.trello.com/1';

export type TrelloMember = { id: string; username: string; fullName?: string };
export type TrelloBoard = { id: string; name: string; url?: string };
export type TrelloList = { id: string; name: string };
type TrelloCard = { id: string; url: string; shortUrl?: string };

// Where cards go: a board and one of its lists
export type BoardTarget = {
  boardId: string;
  boardName: string;
  boardUrl: string | null;
  listId: string;
  listName: string;
};

export type TrelloStatus = {
  configured: boolean; // TRELLO_API_KEY is set on the server
  connected: boolean;
  username: string | null;
  boardId: string | null;
  boardName: string | null;
  boardUrl: string | null;
  listId: string | null;
  listName: string | null;
  // The workspace's board was chosen by this user (their token sends the cards)
  targetConnectedByMe: boolean;
};

// The Trello part of a review: only for this meeting, the default board stays as it is
export type TrelloReviewChoice = {
  trelloTarget?: TrelloTargetDto;
  newBoardName?: string;
};

// What happened on Trello after a review (shown on the review page)
export type TrelloSendResult = {
  connected: boolean;
  // board_failed: the board of the meeting could not be created or checked (error says why)
  status:
    'sent' | 'not_configured' | 'not_connected' | 'no_list' | 'board_failed';
  sentCount: number;
  failedCount: number;
  boardName: string | null;
  boardUrl: string | null;
  listName: string | null;
  error: string | null;
};

export type TrelloRecentTask = {
  id: string;
  title: string;
  meetingId: string;
  meetingTitle: string;
  sentToTrelloAt: Date;
  trelloCardUrl: string | null;
};

export type TrelloRecent = {
  connected: boolean;
  sentCount: number; // all the workspace's tasks sent to Trello
  tasks: TrelloRecentTask[];
};

// Trello answered with an error status (401: the token was revoked or is invalid)
export class TrelloApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

// A new board could not be completed (e.g. a list failed): the message is for the user
export class TrelloBoardError extends Error {}

const TRELLO_ID = /^[0-9a-f]{24}$/i;
const ERROR_MAX_LENGTH = 500;
const DESC_MAX_LENGTH = 16000; // Trello's limit is 16384

// What the user sees on /tasks or the review page when Trello failed
export function describeError(error: unknown): string {
  if (error instanceof TrelloBoardError) {
    return error.message.slice(0, ERROR_MAX_LENGTH);
  }
  if (error instanceof TrelloApiError) {
    if (error.status === 401) {
      return 'Trello refused the access: reconnect Trello in Settings.';
    }
    if (error.status === 404) {
      return 'The Trello board or list was not found: choose another one in Settings.';
    }
    return `Trello error (${error.status}): ${error.message}`.slice(
      0,
      ERROR_MAX_LENGTH,
    );
  }
  return 'Trello could not be reached. Retry in a moment.';
}

// Trimmed, 1 to 100 characters (also checked by the DTOs)
export function validBoardName(name: unknown): string {
  const trimmed = typeof name === 'string' ? name.trim() : '';
  if (!trimmed) {
    throw new BadRequestException('The board needs a name.');
  }
  if (trimmed.length > BOARD_NAME_MAX_LENGTH) {
    throw new BadRequestException(
      `The board name must be at most ${BOARD_NAME_MAX_LENGTH} characters.`,
    );
  }
  return trimmed;
}

// Each user connects their own Trello account; a project manager chooses the workspace's board with it.
// Approved tasks become cards in that board, sent with the token of whoever chose it.
@Injectable()
export class TrelloService {
  private readonly logger = new Logger(TrelloService.name);
  // Meetings whose tasks are being sent in this process: no duplicate board or cards on a double submit
  private readonly sending = new Set<string>();

  constructor(
    private readonly config: ConfigService,
    @InjectRepository(TrelloConnection)
    private readonly connectionsRepository: Repository<TrelloConnection>,
    @InjectRepository(WorkspaceTrelloTarget)
    private readonly targetsRepository: Repository<WorkspaceTrelloTarget>,
    @InjectRepository(Task)
    private readonly tasksRepository: Repository<Task>,
    @InjectRepository(Meeting)
    private readonly meetingsRepository: Repository<Meeting>,
  ) {}

  // ===== Configuration =====

  private apiKey(): string | null {
    return this.config.get<string>('TRELLO_API_KEY')?.trim() || null;
  }

  private requireApiKey(): string {
    const key = this.apiKey();
    if (!key) {
      throw new ServiceUnavailableException(
        'Trello is not configured on the server (TRELLO_API_KEY).',
      );
    }
    return key;
  }

  private encryptionKey(): Buffer {
    try {
      return parseEncryptionKey(
        this.config.get<string>('TRELLO_TOKEN_ENC_KEY'),
      );
    } catch (error) {
      this.logger.error((error as Error).message);
      throw new ServiceUnavailableException(
        'Trello is not configured on the server (TRELLO_TOKEN_ENC_KEY).',
      );
    }
  }

  private frontendUrl(): string {
    return this.config
      .get<string>('FRONTEND_URL', 'http://localhost:3000')
      .replace(/\/+$/, '');
  }

  // ===== Trello REST API =====

  // The key and token go in the Authorization header, never in the URL (no tokens in logs)
  private async call<T>(
    token: string,
    method: 'GET' | 'POST',
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T> {
    const key = this.requireApiKey();
    const init: RequestInit = {
      method,
      headers: {
        Accept: 'application/json',
        Authorization: `OAuth oauth_consumer_key="${key}", oauth_token="${token}"`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      signal: AbortSignal.timeout(15_000),
    };
    if (body) init.body = JSON.stringify(body);

    let response: Response;
    try {
      response = await fetch(TRELLO_API + path, init);
    } catch {
      throw new Error('Trello is not reachable.');
    }
    if (!response.ok) {
      const text = (await response.text().catch(() => '')).trim();
      throw new TrelloApiError(response.status, text || response.statusText);
    }
    return (await response.json()) as T;
  }

  getMe(token: string): Promise<TrelloMember> {
    return this.call<TrelloMember>(
      token,
      'GET',
      '/members/me?fields=username,fullName',
    );
  }

  getBoards(token: string): Promise<TrelloBoard[]> {
    return this.call<TrelloBoard[]>(
      token,
      'GET',
      '/members/me/boards?filter=open&fields=name,url',
    );
  }

  getBoard(token: string, boardId: string): Promise<TrelloBoard> {
    return this.call<TrelloBoard>(
      token,
      'GET',
      `/boards/${encodeURIComponent(boardId)}?fields=name,url`,
    );
  }

  getLists(token: string, boardId: string): Promise<TrelloList[]> {
    return this.call<TrelloList[]>(
      token,
      'GET',
      `/boards/${encodeURIComponent(boardId)}/lists?filter=open&fields=name`,
    );
  }

  // A new board with the 5 default lists, created one by one so their order is guaranteed.
  // Returns the board with its "To Do" list.
  async createBoardWithLists(
    token: string,
    name: string,
  ): Promise<BoardTarget> {
    const board = await this.call<TrelloBoard & { shortUrl?: string }>(
      token,
      'POST',
      '/boards',
      { name, defaultLists: false },
    );
    const boardUrl = board.shortUrl ?? board.url ?? null;

    let target: TrelloList | null = null;
    for (const listName of TRELLO_DEFAULT_LISTS) {
      try {
        const list = await this.call<TrelloList>(token, 'POST', '/lists', {
          name: listName,
          idBoard: board.id,
          pos: 'bottom',
        });
        if (listName === TRELLO_TARGET_LIST) target = list;
      } catch (error) {
        throw new TrelloBoardError(
          `The board "${name}" was created, but its list "${listName}" could not be added (${describeError(error)}). ` +
            'Delete the board in Trello and try again.',
        );
      }
    }
    if (!target) {
      throw new TrelloBoardError(
        `The board "${name}" has no "${TRELLO_TARGET_LIST}" list.`,
      );
    }

    return {
      boardId: board.id,
      boardName: board.name ?? name,
      boardUrl,
      listId: target.id,
      listName: target.name ?? TRELLO_TARGET_LIST,
    };
  }

  // An existing board and list chosen by the user: the list must be an open list of the board.
  // The names come from Trello.
  async checkTarget(
    token: string,
    target: Pick<TrelloTargetDto, 'boardId' | 'listId'>,
  ): Promise<BoardTarget> {
    if (!TRELLO_ID.test(target.boardId) || !TRELLO_ID.test(target.listId)) {
      throw new TrelloBoardError('Choose a Trello board and a list.');
    }
    const [board, lists] = await Promise.all([
      this.getBoard(token, target.boardId),
      this.getLists(token, target.boardId),
    ]);
    const list = lists.find((l) => l.id === target.listId);
    if (!list) {
      throw new TrelloBoardError(
        'This list is not an open list of the chosen board.',
      );
    }
    return {
      boardId: board.id,
      boardName: board.name.slice(0, 200),
      boardUrl: board.url ?? null,
      listId: list.id,
      listName: list.name.slice(0, 200),
    };
  }

  createCard(
    token: string,
    listId: string,
    task: Task,
    meeting: Meeting,
  ): Promise<TrelloCard> {
    const meetingDate =
      meeting.meetingDate ?? localDay(meeting.startedAt ?? meeting.createdAt);
    const assignee = task.assigneeName ?? task.assigneeEmail ?? 'Unassigned';
    const desc = [
      task.description?.trim() ?? '',
      '',
      `Assignee: ${assignee}`,
      `From meeting: ${meeting.title} (${meetingDate})`,
      `${this.frontendUrl()}/meetings/${meeting.id}`,
    ]
      .join('\n')
      .trim()
      .slice(0, DESC_MAX_LENGTH);

    // A due date the AI got wrong (e.g. the wrong year) is never sent to Trello
    let due = task.dueDate;
    const problem =
      due && implausibleDueDate(due, meetingReferenceDay(meeting));
    if (problem) {
      this.logger.warn(
        `Due date not sent to Trello (task ${task.id}): ${problem}`,
      );
      due = null;
    }

    return this.call<TrelloCard>(token, 'POST', '/cards', {
      idList: listId,
      name: task.title,
      desc,
      pos: 'bottom',
      // A date alone is due at 09:00 in DEFAULT_TIMEZONE (not midnight UTC)
      ...(due ? { due: dueToIso(due) } : {}),
    });
  }

  // ===== Connection (one Trello account per user) =====

  private findConnection(userId: string): Promise<TrelloConnection | null> {
    return this.connectionsRepository.findOne({ where: { userId } });
  }

  private findTarget(
    workspaceId: string,
  ): Promise<WorkspaceTrelloTarget | null> {
    return this.targetsRepository.findOne({ where: { workspaceId } });
  }

  // The connection with its decrypted token; 400 when Trello is not connected
  private async connectionWithToken(
    userId: string,
  ): Promise<{ connection: TrelloConnection; token: string }> {
    const connection = await this.connectionsRepository.findOne({
      where: { userId },
      select: {
        id: true,
        userId: true,
        tokenEncrypted: true,
        trelloMemberId: true,
        trelloUsername: true,
      },
    });
    if (!connection) {
      throw new BadRequestException('Trello is not connected.');
    }
    const token = decryptToken(connection.tokenEncrypted, this.encryptionKey());
    return { connection, token };
  }

  // Trello's errors as HTTP errors for the settings endpoints
  private async trelloRequest<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof TrelloBoardError) {
        throw new BadGatewayException(error.message);
      }
      if (error instanceof TrelloApiError && error.status === 401) {
        throw new BadRequestException(
          'Trello refused the access: disconnect and connect Trello again.',
        );
      }
      if (error instanceof TrelloApiError && error.status === 404) {
        throw new NotFoundException('Not found on Trello.');
      }
      this.logger.warn(`Trello request failed: ${(error as Error).message}`);
      throw new BadGatewayException(
        'Trello did not answer correctly. Try again in a moment.',
      );
    }
  }

  // GET /trello/auth-url: Trello's authorize page, which comes back to /settings/trello/callback#token=…
  authUrl(): { url: string } {
    const params = new URLSearchParams({
      expiration: 'never',
      name: 'MeetMind',
      scope: 'read,write',
      response_type: 'token',
      key: this.requireApiKey(),
      return_url: `${this.frontendUrl()}/settings/trello/callback`,
      callback_method: 'fragment',
    });
    return { url: `https://trello.com/1/authorize?${params.toString()}` };
  }

  // The user's own Trello account, and the board of the workspace (whoever chose it)
  async status(workspaceId: string, userId: string): Promise<TrelloStatus> {
    const [connection, target] = await Promise.all([
      this.findConnection(userId),
      this.findTarget(workspaceId),
    ]);
    return {
      configured: this.apiKey() !== null,
      connected: connection !== null,
      username: connection?.trelloUsername ?? null,
      boardId: target?.boardId ?? null,
      boardName: target?.boardName ?? null,
      boardUrl: target?.boardUrl ?? null,
      listId: target?.listId ?? null,
      listName: target?.listName ?? null,
      targetConnectedByMe: target ? target.connectedUserId === userId : false,
    };
  }

  // POST /trello/connect: the token is checked with Trello, then stored encrypted
  async connect(
    workspaceId: string,
    userId: string,
    token: string,
  ): Promise<TrelloStatus> {
    const key = this.encryptionKey();
    let member: TrelloMember;
    try {
      member = await this.getMe(token);
    } catch (error) {
      if (error instanceof TrelloApiError && error.status === 401) {
        throw new BadRequestException(
          'Trello did not accept this token. Connect Trello again.',
        );
      }
      throw new BadGatewayException(
        'Trello could not be reached. Try again in a moment.',
      );
    }

    const existing = await this.findConnection(userId);
    // Another Trello account: the boards this user chose belong to the old one
    if (existing && existing.trelloMemberId !== member.id) {
      await this.targetsRepository.delete({ connectedUserId: userId });
    }
    await this.connectionsRepository.save({
      ...(existing ? { id: existing.id } : {}),
      userId,
      tokenEncrypted: encryptToken(token, key),
      trelloMemberId: member.id,
      trelloUsername: member.username,
    });
    return this.status(workspaceId, userId);
  }

  // The boards this user chose for their workspaces go too: their token sent the cards
  async disconnect(userId: string): Promise<void> {
    await this.targetsRepository.delete({ connectedUserId: userId });
    await this.connectionsRepository.delete({ userId });
  }

  async boards(userId: string): Promise<TrelloBoard[]> {
    const { token } = await this.connectionWithToken(userId);
    const boards = await this.trelloRequest(() => this.getBoards(token));
    return boards.map(({ id, name, url }) => ({ id, name, url }));
  }

  async lists(userId: string, boardId: string): Promise<TrelloList[]> {
    if (!TRELLO_ID.test(boardId)) {
      throw new BadRequestException('Invalid Trello board id.');
    }
    const { token } = await this.connectionWithToken(userId);
    const lists = await this.trelloRequest(() => this.getLists(token, boardId));
    return lists.map(({ id, name }) => ({ id, name }));
  }

  // The workspace's board, sent with this user's token from now on
  private async saveWorkspaceTarget(
    workspaceId: string,
    userId: string,
    target: BoardTarget,
  ): Promise<void> {
    await this.targetsRepository.upsert(
      {
        workspaceId,
        connectedUserId: userId,
        boardId: target.boardId,
        boardName: target.boardName.slice(0, 200),
        boardUrl: target.boardUrl,
        listId: target.listId,
        listName: target.listName.slice(0, 200),
      },
      ['workspaceId'],
    );
  }

  // PATCH /trello/target: the list must belong to the board; the names come from Trello
  async setTarget(
    workspaceId: string,
    userId: string,
    dto: TrelloTargetDto,
  ): Promise<TrelloStatus> {
    const { token } = await this.connectionWithToken(userId);
    const target = await this.trelloRequest(() => this.checkTarget(token, dto));
    await this.saveWorkspaceTarget(workspaceId, userId, target);
    return this.status(workspaceId, userId);
  }

  // POST /trello/boards: a new board with the 5 default lists, saved as the workspace's target
  async createBoard(
    workspaceId: string,
    userId: string,
    name: string,
  ): Promise<BoardTarget> {
    const boardName = validBoardName(name);
    const { token } = await this.connectionWithToken(userId);
    const board = await this.trelloRequest(() =>
      this.createBoardWithLists(token, boardName),
    );
    await this.saveWorkspaceTarget(workspaceId, userId, board);
    this.logger.log(
      `Trello board created and set as default (workspace ${workspaceId})`,
    );
    return board;
  }

  // ===== Sending tasks =====

  // Whose Trello token sends to a board: the user who chose the workspace's board for that board,
  // else the acting project manager (a board they picked or created themself)
  private tokenOwner(
    target: WorkspaceTrelloTarget | null,
    boardId: string | null,
    actingUserId: string,
  ): string {
    return target && (!boardId || boardId === target.boardId)
      ? target.connectedUserId
      : actingUserId;
  }

  // Creates the card and records it on the task; on failure the error is stored instead. Never throws.
  private async sendOne(
    token: string,
    listId: string,
    task: Task & { meeting: Meeting },
  ): Promise<boolean> {
    try {
      const card = await this.createCard(token, listId, task, task.meeting);
      await this.tasksRepository.update(task.id, {
        trelloCardId: card.id,
        trelloCardUrl: card.shortUrl ?? card.url ?? null,
        sentToTrelloAt: new Date(),
        trelloError: null,
      });
      return true;
    } catch (error) {
      const message = describeError(error);
      this.logger.warn(`Trello card not created (task ${task.id}): ${message}`);
      await this.tasksRepository.update(task.id, { trelloError: message });
      return false;
    }
  }

  // The meeting's board: the one already saved on it (a retry never creates a second board),
  // else a new board, else the chosen list, else the workspace's. Saved on the meeting
  // BEFORE any card is sent. null: no target at all (no workspace board chosen).
  private async meetingTarget(
    meeting: Meeting,
    workspaceTarget: WorkspaceTrelloTarget | null,
    token: string,
    choice: TrelloReviewChoice,
  ): Promise<BoardTarget | null> {
    if (meeting.trelloBoardId && meeting.trelloListId) {
      return {
        boardId: meeting.trelloBoardId,
        boardName: meeting.trelloBoardName ?? '',
        boardUrl: meeting.trelloBoardUrl,
        listId: meeting.trelloListId,
        listName: meeting.trelloListName ?? '',
      };
    }

    let target: BoardTarget | null;
    if (choice.newBoardName) {
      // Only for this meeting: the workspace's board is not changed
      target = await this.createBoardWithLists(
        token,
        validBoardName(choice.newBoardName),
      );
    } else if (choice.trelloTarget) {
      target = await this.checkTarget(token, choice.trelloTarget);
    } else if (workspaceTarget) {
      target = {
        boardId: workspaceTarget.boardId,
        boardName: workspaceTarget.boardName,
        boardUrl: workspaceTarget.boardUrl,
        listId: workspaceTarget.listId,
        listName: workspaceTarget.listName,
      };
    } else {
      return null;
    }

    await this.meetingsRepository.update(meeting.id, {
      trelloBoardId: target.boardId,
      trelloBoardName: target.boardName.slice(0, 200),
      trelloBoardUrl: target.boardUrl,
      trelloListId: target.listId,
      trelloListName: target.listName.slice(0, 200),
    });
    return target;
  }

  // After the review: every approved task of the meeting not sent yet becomes a card.
  // userId: the approving project manager. Skips silently when Trello is not connected or has no list.
  // Never throws.
  async sendApprovedTasks(
    meetingId: string,
    workspaceId: string,
    userId: string,
    choice: TrelloReviewChoice = {},
  ): Promise<TrelloSendResult> {
    const empty: TrelloSendResult = {
      connected: true,
      status: 'sent',
      sentCount: 0,
      failedCount: 0,
      boardName: null,
      boardUrl: null,
      listName: null,
      error: null,
    };
    if (!this.apiKey()) {
      return { ...empty, connected: false, status: 'not_configured' };
    }
    if (this.sending.has(meetingId)) return empty;
    this.sending.add(meetingId);
    try {
      const meeting = await this.meetingsRepository.findOne({
        where: { id: meetingId, workspaceId },
      });
      if (!meeting) return empty;
      const workspaceTarget = await this.findTarget(workspaceId);

      // A board picked or created at the review is the acting user's (from their own account)
      const chosen = Boolean(choice.newBoardName || choice.trelloTarget);
      const ownerId =
        chosen && !meeting.trelloListId
          ? userId
          : this.tokenOwner(workspaceTarget, meeting.trelloBoardId, userId);
      const connection = await this.findConnection(ownerId);
      if (!connection) {
        return { ...empty, connected: false, status: 'not_connected' };
      }

      const tasks = (await this.tasksRepository.find({
        where: {
          meetingId,
          workspaceId,
          status: In([...APPROVED_TASK_STATUSES]),
          trelloCardId: IsNull(),
        },
        relations: { meeting: true },
        order: { position: 'ASC' },
      })) as (Task & { meeting: Meeting })[];

      // Stored on every task waiting for a card, so /tasks can retry them
      const failAll = async (error: string): Promise<TrelloSendResult> => {
        if (tasks.length > 0) {
          await this.tasksRepository.update(
            { id: In(tasks.map((t) => t.id)) },
            { trelloError: error },
          );
        }
        return {
          ...empty,
          status: 'board_failed',
          failedCount: tasks.length,
          error,
        };
      };

      let token: string;
      try {
        token = (await this.connectionWithToken(ownerId)).token;
      } catch (error) {
        this.logger.warn(
          `Trello token unreadable (user ${ownerId}): ${(error as Error).message}`,
        );
        return failAll(
          'The Trello token could not be read: connect Trello again in Settings.',
        );
      }

      // Nothing to send and no board yet: do not create a board for nothing
      if (tasks.length === 0 && !meeting.trelloListId) {
        if (!chosen && !workspaceTarget) {
          return { ...empty, status: 'no_list' };
        }
        return empty;
      }

      let target: BoardTarget | null;
      try {
        target = await this.meetingTarget(
          meeting,
          workspaceTarget,
          token,
          choice,
        );
      } catch (error) {
        const message = describeError(error);
        this.logger.warn(
          `Trello board of meeting ${meetingId} not ready: ${message}`,
        );
        return failAll(message);
      }
      if (!target) return { ...empty, status: 'no_list' };

      let sentCount = 0;
      // One by one, in the review's order: the cards keep the same order in the list
      for (const task of tasks) {
        if (await this.sendOne(token, target.listId, task)) sentCount++;
      }
      return {
        ...empty,
        sentCount,
        failedCount: tasks.length - sentCount,
        boardName: target.boardName,
        boardUrl: target.boardUrl,
        listName: target.listName,
      };
    } catch (error) {
      this.logger.error(
        `Sending the tasks of meeting ${meetingId} to Trello failed: ${(error as Error).message}`,
      );
      return { ...empty, error: 'Trello could not be reached.' };
    } finally {
      this.sending.delete(meetingId);
    }
  }

  // POST /trello/tasks/:id/send: send (or retry) one approved task, to its meeting's list
  async sendTask(
    workspaceId: string,
    userId: string,
    taskId: string,
  ): Promise<TaskView> {
    const task = (await this.tasksRepository.findOne({
      where: { id: taskId, workspaceId },
      relations: { meeting: true },
    })) as (Task & { meeting: Meeting }) | null;
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (!(APPROVED_TASK_STATUSES as readonly string[]).includes(task.status)) {
      throw new BadRequestException(
        'Only approved tasks can be sent to Trello.',
      );
    }
    if (task.trelloCardId) {
      throw new ConflictException('This task is already on Trello.');
    }

    const workspaceTarget = await this.findTarget(workspaceId);
    const listId = task.meeting.trelloListId ?? workspaceTarget?.listId;
    if (!listId) {
      throw new BadRequestException(
        'Choose a Trello board and list in Settings first.',
      );
    }
    const ownerId = this.tokenOwner(
      workspaceTarget,
      task.meeting.trelloBoardId,
      userId,
    );
    const { token } = await this.connectionWithToken(ownerId);
    this.requireApiKey();
    await this.sendOne(token, listId, task);

    const updated = await this.tasksRepository.findOneOrFail({
      where: { id: taskId },
      relations: { meeting: true },
    });
    return toView(updated);
  }

  // GET /trello/recent: the workspace's last tasks sent, for the dashboard
  async recent(
    workspaceId: string,
    userId: string,
    limit: number,
  ): Promise<TrelloRecent> {
    const sentWhere = {
      workspaceId,
      trelloCardId: Not(IsNull()),
    };
    const [connection, target, sentCount, tasks] = await Promise.all([
      this.findConnection(userId),
      this.findTarget(workspaceId),
      this.tasksRepository.count({ where: sentWhere }),
      this.tasksRepository.find({
        where: sentWhere,
        relations: { meeting: true },
        order: { sentToTrelloAt: 'DESC' },
        take: limit,
      }),
    ]);
    return {
      // The workspace sends to Trello (a board is chosen), or this user has their own account connected
      connected: target !== null || connection !== null,
      sentCount,
      tasks: tasks.map((task) => ({
        id: task.id,
        title: task.title,
        meetingId: task.meetingId,
        meetingTitle: task.meeting?.title ?? '',
        sentToTrelloAt: task.sentToTrelloAt!,
        trelloCardUrl: task.trelloCardUrl,
      })),
    };
  }
}
