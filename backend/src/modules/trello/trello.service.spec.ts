import { BadRequestException, ConflictException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { IsNull } from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { Task } from '../tasks/task.entity';
import { CreateTrelloBoardDto } from './dto/create-trello-board.dto';
import {
  decryptToken,
  encryptToken,
  parseEncryptionKey,
  TrelloKeyError,
} from './trello-crypto';
import { dueToIso } from './trello-dates';
import { TrelloConnection } from './trello-connection.entity';
import { WorkspaceTrelloTarget } from './workspace-trello-target.entity';
import { TRELLO_DEFAULT_LISTS } from './trello.constants';
import {
  TRELLO_API,
  TrelloBoardError,
  TrelloService,
  validBoardName,
} from './trello.service';

const ENC_KEY_HEX = 'a'.repeat(64);
const API_KEY = 'test-api-key';
const USER_TOKEN = 'ATTAusertoken123';

describe('trello-crypto', () => {
  const key = parseEncryptionKey(ENC_KEY_HEX);

  it('decrypts what it encrypted', () => {
    const stored = encryptToken(USER_TOKEN, key);
    expect(stored.startsWith('v1:')).toBe(true);
    expect(stored).not.toContain(USER_TOKEN);
    expect(decryptToken(stored, key)).toBe(USER_TOKEN);
  });

  it('uses a new IV each time', () => {
    expect(encryptToken(USER_TOKEN, key)).not.toBe(
      encryptToken(USER_TOKEN, key),
    );
  });

  it('refuses a tampered value or another key', () => {
    const stored = encryptToken(USER_TOKEN, key);
    const payload = Buffer.from(stored.slice(3), 'base64');
    payload[payload.length - 1] ^= 0xff;
    expect(() =>
      decryptToken(`v1:${payload.toString('base64')}`, key),
    ).toThrow();
    expect(() =>
      decryptToken(stored, parseEncryptionKey('b'.repeat(64))),
    ).toThrow();
  });

  it('accepts a 32-byte key in hex or base64 only', () => {
    expect(parseEncryptionKey(ENC_KEY_HEX)).toHaveLength(32);
    expect(
      parseEncryptionKey(Buffer.alloc(32, 7).toString('base64')),
    ).toHaveLength(32);
    expect(() => parseEncryptionKey('too-short')).toThrow(TrelloKeyError);
    expect(() => parseEncryptionKey(undefined)).toThrow(TrelloKeyError);
  });
});

describe('dueToIso', () => {
  it('puts a date without time at 09:00 Africa/Tunis (UTC+1), in ISO UTC', () => {
    expect(dueToIso('2026-12-11')).toBe('2026-12-11T08:00:00.000Z');
    expect(dueToIso('2026-07-01')).toBe('2026-07-01T08:00:00.000Z');
  });

  it('keeps a given time (read in the time zone) or a full ISO date', () => {
    expect(dueToIso('2026-12-11T14:30')).toBe('2026-12-11T13:30:00.000Z');
    expect(dueToIso('2026-12-11T14:30:00Z')).toBe('2026-12-11T14:30:00.000Z');
  });

  it('follows daylight saving time in zones that have it', () => {
    expect(dueToIso('2026-07-01', 'Europe/Paris')).toBe(
      '2026-07-01T07:00:00.000Z',
    );
    expect(dueToIso('2026-12-01', 'Europe/Paris')).toBe(
      '2026-12-01T08:00:00.000Z',
    );
  });
});

describe('board name validation', () => {
  const errorsFor = async (name: unknown) =>
    validate(plainToInstance(CreateTrelloBoardDto, { name }));

  it('refuses an empty, blank or too long name (400 through the ValidationPipe)', async () => {
    expect(await errorsFor('')).not.toHaveLength(0);
    expect(await errorsFor('    ')).not.toHaveLength(0);
    expect(await errorsFor('x'.repeat(101))).not.toHaveLength(0);
    expect(await errorsFor(undefined)).not.toHaveLength(0);
  });

  it('accepts and trims 1 to 100 characters', async () => {
    expect(await errorsFor(' MeetMind – Sprint 1 ')).toHaveLength(0);
    expect(await errorsFor('x'.repeat(100))).toHaveLength(0);
    expect(validBoardName('  Sprint 1  ')).toBe('Sprint 1');
    expect(() => validBoardName('   ')).toThrow(BadRequestException);
    expect(() => validBoardName('x'.repeat(101))).toThrow(BadRequestException);
  });
});

describe('TrelloService', () => {
  let service: TrelloService;
  let fetchMock: jest.SpyInstance;

  const ME = 'user-me';
  const WS = 'workspace-a';
  const MEETING_ID = '7f8c2a1e-1b2c-4d5e-8f90-123456789abc';
  const TASK_ID = '11111111-1111-4111-8111-111111111111';
  const DEFAULT_BOARD = 'b'.repeat(24);
  const DEFAULT_LIST = 'c'.repeat(24);
  const NEW_BOARD = 'd'.repeat(24);
  const OTHER_BOARD = 'e'.repeat(24);
  const OTHER_LIST = 'f'.repeat(24);
  // The fake Trello gives each new list the id "list-<name>"
  const NEW_TODO_LIST = 'list-To Do';

  const env: Record<string, string | undefined> = {};
  const config = {
    get: jest.fn((key: string, fallback?: string) => env[key] ?? fallback),
  };

  const connectionsRepository = {
    findOne: jest.fn(),
    save: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };
  const tasksRepository = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneOrFail: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  };
  const meetingsRepository = { findOne: jest.fn(), update: jest.fn() };
  const targetsRepository = {
    findOne: jest.fn(),
    upsert: jest.fn(),
    delete: jest.fn(),
  };

  const meeting = (overrides: Partial<Meeting> = {}) =>
    ({
      id: MEETING_ID,
      title: 'Weekly sync',
      meetingDate: '2026-12-21',
      startedAt: null,
      createdAt: new Date('2026-12-21T08:00:00Z'),
      workspaceId: WS,
      createdById: ME,
      trelloBoardId: null,
      trelloBoardName: null,
      trelloBoardUrl: null,
      trelloListId: null,
      trelloListName: null,
      ...overrides,
    }) as Meeting;

  const task = (overrides: Partial<Task> = {}) =>
    ({
      id: TASK_ID,
      meetingId: MEETING_ID,
      meeting: meeting(),
      position: 0,
      title: 'Finish meetings API',
      description: 'Before Friday',
      assigneeName: 'Saoussen',
      assigneeEmail: null,
      dueDate: '2026-12-25',
      sourceQuote: 'On finit l’API meetings avant vendredi.',
      status: 'todo',
      trelloCardId: null,
      trelloCardUrl: null,
      sentToTrelloAt: null,
      trelloError: null,
      createdAt: new Date('2026-12-21T09:00:00Z'),
      ...overrides,
    }) as Task;

  const connection = (overrides: Partial<TrelloConnection> = {}) =>
    ({
      id: 'conn-1',
      userId: ME,
      tokenEncrypted: encryptToken(USER_TOKEN, parseEncryptionKey(ENC_KEY_HEX)),
      trelloMemberId: 'member-1',
      trelloUsername: 'saoussen',
      ...overrides,
    }) as TrelloConnection;

  // The workspace's board, chosen by ME (whose token sends the cards)
  const workspaceTarget = (overrides: Partial<WorkspaceTrelloTarget> = {}) =>
    ({
      id: 'target-1',
      workspaceId: WS,
      boardId: DEFAULT_BOARD,
      boardName: 'MeetMind – Sprint 1',
      boardUrl: 'https://trello.com/b/default',
      listId: DEFAULT_LIST,
      listName: 'To Do',
      connectedUserId: ME,
      ...overrides,
    }) as WorkspaceTrelloTarget;

  // ===== A fake Trello API behind fetch =====

  type Call = { method: string; path: string; body: Record<string, unknown> };
  let calls: Call[];
  let failOn: ((call: Call) => Response | null) | null;
  let inFlight: number;
  let maxInFlight: number;

  const json = (status: number, body: unknown) =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });

  function trelloAnswer(call: Call): Response {
    const { method, path, body } = call;
    if (method === 'GET' && path.startsWith('/members/me?')) {
      return json(200, { id: 'member-1', username: 'saoussen' });
    }
    if (method === 'POST' && path === '/boards') {
      return json(200, {
        id: NEW_BOARD,
        name: body.name,
        url: 'https://trello.com/b/new/weekly-sync',
        shortUrl: 'https://trello.com/b/new',
      });
    }
    if (method === 'POST' && path === '/lists') {
      return json(200, { id: `list-${String(body.name)}`, name: body.name });
    }
    if (method === 'POST' && path === '/cards') {
      const n = calls.filter((c) => c.path === '/cards').length;
      return json(200, { id: `card-${n}`, url: `https://trello.com/c/${n}` });
    }
    const lists = /^\/boards\/([^/?]+)\/lists/.exec(path);
    if (method === 'GET' && lists) {
      return json(200, [
        { id: OTHER_LIST, name: 'Sprint backlog' },
        { id: 'a'.repeat(24), name: 'Done' },
      ]);
    }
    const board = /^\/boards\/([^/?]+)\?/.exec(path);
    if (method === 'GET' && board) {
      return json(200, {
        id: board[1],
        name: 'Client project',
        url: 'https://trello.com/b/other',
      });
    }
    return json(404, 'not found');
  }

  const cardCalls = () => calls.filter((c) => c.path === '/cards');
  const boardCalls = () =>
    calls.filter((c) => c.method === 'POST' && c.path === '/boards');

  beforeEach(async () => {
    jest.clearAllMocks();
    env.TRELLO_API_KEY = API_KEY;
    env.TRELLO_TOKEN_ENC_KEY = ENC_KEY_HEX;
    env.FRONTEND_URL = 'http://localhost:3000';
    calls = [];
    failOn = null;
    inFlight = 0;
    maxInFlight = 0;

    fetchMock = jest
      .spyOn(global, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = input instanceof Request ? input.url : input.toString();
        const call: Call = {
          method: init?.method ?? 'GET',
          path: url.slice(TRELLO_API.length),
          body: init?.body
            ? (JSON.parse(init.body as string) as Record<string, unknown>)
            : {},
        };
        calls.push(call);
        inFlight++;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((resolve) => setTimeout(resolve, 1));
        inFlight--;
        return failOn?.(call) ?? trelloAnswer(call);
      });

    tasksRepository.update.mockResolvedValue(undefined);
    meetingsRepository.update.mockResolvedValue(undefined);
    meetingsRepository.findOne.mockResolvedValue(meeting());
    connectionsRepository.findOne.mockResolvedValue(connection());
    targetsRepository.findOne.mockResolvedValue(workspaceTarget());

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TrelloService,
        { provide: ConfigService, useValue: config },
        {
          provide: getRepositoryToken(TrelloConnection),
          useValue: connectionsRepository,
        },
        { provide: getRepositoryToken(Task), useValue: tasksRepository },
        { provide: getRepositoryToken(Meeting), useValue: meetingsRepository },
        {
          provide: getRepositoryToken(WorkspaceTrelloTarget),
          useValue: targetsRepository,
        },
      ],
    }).compile();

    service = module.get(TrelloService);
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  describe('createBoardWithLists', () => {
    it('creates the board, then exactly 5 lists one by one, in order, and returns "To Do"', async () => {
      const board = await service.createBoardWithLists(
        USER_TOKEN,
        'MeetMind – Sprint 1',
      );

      expect(boardCalls()).toHaveLength(1);
      expect(boardCalls()[0].body).toEqual({
        name: 'MeetMind – Sprint 1',
        defaultLists: false,
      });
      const lists = calls.filter((c) => c.path === '/lists');
      expect(lists.map((c) => c.body.name)).toEqual([...TRELLO_DEFAULT_LISTS]);
      expect(lists.map((c) => c.body.name)).toEqual([
        'Backlog',
        'To Do',
        'In Progress',
        'In Review',
        'Done',
      ]);
      for (const list of lists) {
        expect(list.body).toMatchObject({ idBoard: NEW_BOARD, pos: 'bottom' });
      }
      // Sequential: never two Trello requests at the same time
      expect(maxInFlight).toBe(1);
      expect(board).toEqual({
        boardId: NEW_BOARD,
        boardName: 'MeetMind – Sprint 1',
        boardUrl: 'https://trello.com/b/new',
        listId: NEW_TODO_LIST,
        listName: 'To Do',
      });
    });

    it('says clearly which list failed', async () => {
      failOn = (call) =>
        call.path === '/lists' && call.body.name === 'In Progress'
          ? json(500, 'boom')
          : null;

      const creating = service.createBoardWithLists(USER_TOKEN, 'Sprint 1');
      await expect(creating).rejects.toThrow(TrelloBoardError);
      await expect(
        service.createBoardWithLists(USER_TOKEN, 'Sprint 1'),
      ).rejects.toThrow(/list "In Progress" could not be added/);
    });
  });

  describe('createBoard (POST /trello/boards)', () => {
    it("saves the new board as the workspace's target, sent with the user's token", async () => {
      const board = await service.createBoard(
        WS,
        ME,
        '  MeetMind – Sprint 1  ',
      );

      expect(boardCalls()[0].body.name).toBe('MeetMind – Sprint 1');
      expect(targetsRepository.upsert).toHaveBeenCalledWith(
        {
          workspaceId: WS,
          connectedUserId: ME,
          boardId: NEW_BOARD,
          boardName: 'MeetMind – Sprint 1',
          boardUrl: 'https://trello.com/b/new',
          listId: NEW_TODO_LIST,
          listName: 'To Do',
        },
        ['workspaceId'],
      );
      expect(board.listName).toBe('To Do');
    });

    it('refuses an invalid name (400) without calling Trello', async () => {
      await expect(service.createBoard(WS, ME, '   ')).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.createBoard(WS, ME, 'x'.repeat(101)),
      ).rejects.toThrow(BadRequestException);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(targetsRepository.upsert).not.toHaveBeenCalled();
    });
  });

  describe('sendApprovedTasks', () => {
    it('skips silently when the user has not connected Trello', async () => {
      connectionsRepository.findOne.mockResolvedValue(null);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(result).toMatchObject({
        connected: false,
        status: 'not_connected',
      });
      expect(tasksRepository.find).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('skips silently when Trello is not configured on the server', async () => {
      env.TRELLO_API_KEY = undefined;

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(result).toMatchObject({ status: 'not_configured' });
      expect(connectionsRepository.findOne).not.toHaveBeenCalled();
    });

    it('skips silently when there is no list (no workspace board, nothing chosen)', async () => {
      targetsRepository.findOne.mockResolvedValue(null);
      tasksRepository.find.mockResolvedValue([task()]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(result).toMatchObject({ status: 'no_list', sentCount: 0 });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('only picks the tasks without a card (no duplicates on retry)', async () => {
      tasksRepository.find.mockResolvedValue([]);

      await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(tasksRepository.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            meetingId: MEETING_ID,
            workspaceId: WS,
            trelloCardId: IsNull(),
          }),
        }),
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('never sends a due date before the meeting (wrong year) to Trello', async () => {
      tasksRepository.find.mockResolvedValue([task({ dueDate: '2016-12-26' })]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(result).toMatchObject({ sentCount: 1, failedCount: 0 });
      expect(cardCalls()).toHaveLength(1);
      expect(cardCalls()[0].body).not.toHaveProperty('due');
    });

    it("sends to the workspace's board and saves it on the meeting", async () => {
      tasksRepository.find.mockResolvedValue([task()]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(cardCalls()).toHaveLength(1);
      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      // The token goes in the header, never in the URL
      expect(String(fetchMock.mock.calls[0][0])).not.toContain(USER_TOKEN);
      expect((init.headers as Record<string, string>).Authorization).toBe(
        `OAuth oauth_consumer_key="${API_KEY}", oauth_token="${USER_TOKEN}"`,
      );
      expect(cardCalls()[0].body).toMatchObject({
        idList: DEFAULT_LIST,
        name: 'Finish meetings API',
        pos: 'bottom',
        // 09:00 Africa/Tunis
        due: '2026-12-25T08:00:00.000Z',
        desc:
          'Before Friday\n\nAssignee: Saoussen\nFrom meeting: Weekly sync (2026-12-21)\n' +
          `http://localhost:3000/meetings/${MEETING_ID}`,
      });
      expect(meetingsRepository.update).toHaveBeenCalledWith(
        MEETING_ID,
        expect.objectContaining({
          trelloBoardId: DEFAULT_BOARD,
          trelloListId: DEFAULT_LIST,
        }),
      );
      expect(tasksRepository.update).toHaveBeenCalledWith(TASK_ID, {
        trelloCardId: 'card-1',
        trelloCardUrl: 'https://trello.com/c/1',
        sentToTrelloAt: expect.any(Date),
        trelloError: null,
      });
      expect(result).toEqual({
        connected: true,
        status: 'sent',
        sentCount: 1,
        failedCount: 0,
        boardName: 'MeetMind – Sprint 1',
        boardUrl: 'https://trello.com/b/default',
        listName: 'To Do',
        error: null,
      });
    });

    it('with newBoardName: creates ONE board only for this meeting, saves it first, sends to its "To Do"', async () => {
      tasksRepository.find.mockResolvedValue([
        task(),
        task({ id: 'task-2', title: 'Trello integration', position: 1 }),
      ]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME, {
        newBoardName: 'Weekly sync – Dec 21',
      });

      expect(boardCalls()).toHaveLength(1);
      expect(boardCalls()[0].body.name).toBe('Weekly sync – Dec 21');
      // The workspace's board stays as it is
      expect(targetsRepository.upsert).not.toHaveBeenCalled();
      // Saved on the meeting before the first card
      expect(meetingsRepository.update).toHaveBeenCalledWith(MEETING_ID, {
        trelloBoardId: NEW_BOARD,
        trelloBoardName: 'Weekly sync – Dec 21',
        trelloBoardUrl: 'https://trello.com/b/new',
        trelloListId: NEW_TODO_LIST,
        trelloListName: 'To Do',
      });
      const savedAt = meetingsRepository.update.mock.invocationCallOrder[0];
      const firstCardAt = Math.min(
        ...tasksRepository.update.mock.invocationCallOrder,
      );
      expect(savedAt).toBeLessThan(firstCardAt);
      expect(cardCalls().map((c) => c.body.idList)).toEqual([
        NEW_TODO_LIST,
        NEW_TODO_LIST,
      ]);
      expect(result).toMatchObject({
        sentCount: 2,
        failedCount: 0,
        boardName: 'Weekly sync – Dec 21',
        boardUrl: 'https://trello.com/b/new',
      });
    });

    it('again later: reuses the meeting board, no second board and no duplicate cards', async () => {
      // First review: board created, cards sent
      tasksRepository.find.mockResolvedValueOnce([task()]);
      await service.sendApprovedTasks(MEETING_ID, WS, ME, {
        newBoardName: 'Weekly sync – Dec 21',
      });
      expect(boardCalls()).toHaveLength(1);
      expect(cardCalls()).toHaveLength(1);

      // Called again: the board is saved on the meeting, the task already has its card
      meetingsRepository.findOne.mockResolvedValue(
        meeting({
          trelloBoardId: NEW_BOARD,
          trelloBoardName: 'Weekly sync – Dec 21',
          trelloBoardUrl: 'https://trello.com/b/new',
          trelloListId: NEW_TODO_LIST,
          trelloListName: 'To Do',
        }),
      );
      tasksRepository.find.mockResolvedValueOnce([]);
      await service.sendApprovedTasks(MEETING_ID, WS, ME, {
        newBoardName: 'Weekly sync – Dec 21',
      });

      // A task left without a card (e.g. it failed) also goes to the same board
      tasksRepository.find.mockResolvedValueOnce([
        task({ id: 'task-3', title: 'Prepare demo script' }),
      ]);
      await service.sendApprovedTasks(MEETING_ID, WS, ME, {
        newBoardName: 'Weekly sync – Dec 21',
      });

      expect(boardCalls()).toHaveLength(1);
      expect(cardCalls()).toHaveLength(2);
      expect(cardCalls()[1].body.idList).toBe(NEW_TODO_LIST);
    });

    it('with trelloTarget: checks it and sends to that list, default unchanged', async () => {
      tasksRepository.find.mockResolvedValue([task()]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME, {
        trelloTarget: {
          boardId: OTHER_BOARD,
          boardName: 'ignored',
          listId: OTHER_LIST,
          listName: 'ignored',
        },
      });

      expect(boardCalls()).toHaveLength(0);
      expect(cardCalls()[0].body.idList).toBe(OTHER_LIST);
      expect(targetsRepository.upsert).not.toHaveBeenCalled();
      // The names come from Trello
      expect(meetingsRepository.update).toHaveBeenCalledWith(MEETING_ID, {
        trelloBoardId: OTHER_BOARD,
        trelloBoardName: 'Client project',
        trelloBoardUrl: 'https://trello.com/b/other',
        trelloListId: OTHER_LIST,
        trelloListName: 'Sprint backlog',
      });
      expect(result).toMatchObject({
        sentCount: 1,
        boardName: 'Client project',
      });
    });

    it("uses the token of the manager who chose the workspace's board", async () => {
      targetsRepository.findOne.mockResolvedValue(
        workspaceTarget({ connectedUserId: 'user-boss' }),
      );
      tasksRepository.find.mockResolvedValue([task()]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(targetsRepository.findOne).toHaveBeenCalledWith({
        where: { workspaceId: WS },
      });
      expect(connectionsRepository.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: { userId: 'user-boss' } }),
      );
      expect(result).toMatchObject({ status: 'sent', sentCount: 1 });
    });

    it('is not_connected when that manager disconnected Trello', async () => {
      targetsRepository.findOne.mockResolvedValue(
        workspaceTarget({ connectedUserId: 'user-boss' }),
      );
      connectionsRepository.findOne.mockResolvedValue(null);
      tasksRepository.find.mockResolvedValue([task()]);

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(result).toMatchObject({ status: 'not_connected', sentCount: 0 });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('never sends a meeting of another workspace', async () => {
      meetingsRepository.findOne.mockResolvedValue(null);
      tasksRepository.find.mockResolvedValue([task()]);

      await service.sendApprovedTasks(MEETING_ID, 'workspace-b', ME);

      expect(meetingsRepository.findOne).toHaveBeenCalledWith({
        where: { id: MEETING_ID, workspaceId: 'workspace-b' },
      });
      expect(cardCalls()).toHaveLength(0);
    });

    it('stores the error on the task and does not throw when Trello fails', async () => {
      tasksRepository.find.mockResolvedValue([
        task(),
        task({ id: 'task-2', title: 'Trello integration' }),
      ]);
      let cards = 0;
      failOn = (call) => {
        if (call.path !== '/cards') return null;
        cards++;
        if (cards === 1) return json(401, 'invalid token');
        throw new TypeError('fetch failed');
      };

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME);

      expect(result).toMatchObject({ sentCount: 0, failedCount: 2 });
      expect(tasksRepository.update).toHaveBeenCalledWith(TASK_ID, {
        trelloError: 'Trello refused the access: reconnect Trello in Settings.',
      });
      expect(tasksRepository.update).toHaveBeenCalledWith('task-2', {
        trelloError: 'Trello could not be reached. Retry in a moment.',
      });
    });

    it('when the new board fails: the error is stored on the tasks, the review is not failed', async () => {
      tasksRepository.find.mockResolvedValue([task()]);
      failOn = (call) =>
        call.path === '/lists' && call.body.name === 'Done'
          ? json(500, 'boom')
          : null;

      const result = await service.sendApprovedTasks(MEETING_ID, WS, ME, {
        newBoardName: 'Weekly sync – Dec 21',
      });

      expect(result).toMatchObject({
        status: 'board_failed',
        failedCount: 1,
        error: expect.stringContaining('list "Done" could not be added'),
      });
      expect(meetingsRepository.update).not.toHaveBeenCalled();
      expect(cardCalls()).toHaveLength(0);
      expect(tasksRepository.update).toHaveBeenCalledWith(
        { id: expect.anything() },
        { trelloError: expect.stringContaining('Weekly sync – Dec 21') },
      );
    });
  });

  describe('sendTask', () => {
    it('refuses a task that already has a card', async () => {
      tasksRepository.findOne.mockResolvedValue(
        task({ trelloCardId: 'card-1' }),
      );

      await expect(service.sendTask(WS, ME, TASK_ID)).rejects.toThrow(
        ConflictException,
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("retries to the meeting's saved list, not the default one", async () => {
      tasksRepository.findOne.mockResolvedValue(
        task({
          trelloError: 'Trello error (500): boom',
          meeting: meeting({
            trelloBoardId: NEW_BOARD,
            trelloListId: NEW_TODO_LIST,
          }),
        }),
      );
      tasksRepository.findOneOrFail.mockResolvedValue(
        task({
          trelloCardId: 'card-1',
          trelloCardUrl: 'https://trello.com/c/1',
          sentToTrelloAt: new Date(),
        }),
      );

      const view = await service.sendTask(WS, ME, TASK_ID);

      expect(cardCalls()[0].body.idList).toBe(NEW_TODO_LIST);
      expect(tasksRepository.update).toHaveBeenCalledWith(
        TASK_ID,
        expect.objectContaining({ trelloCardId: 'card-1', trelloError: null }),
      );
      expect(view.trelloCardUrl).toBe('https://trello.com/c/1');
    });
  });

  describe('connect', () => {
    it('stores the token encrypted after checking it with Trello', async () => {
      connectionsRepository.findOne.mockResolvedValue(null);

      const status = await service.connect(WS, ME, USER_TOKEN);

      const saved = connectionsRepository.save.mock.calls[0][0] as {
        tokenEncrypted: string;
        trelloUsername: string;
      };
      expect(saved.trelloUsername).toBe('saoussen');
      expect(saved.tokenEncrypted).not.toContain(USER_TOKEN);
      expect(
        decryptToken(saved.tokenEncrypted, parseEncryptionKey(ENC_KEY_HEX)),
      ).toBe(USER_TOKEN);
      expect(JSON.stringify(status)).not.toContain(USER_TOKEN);
    });

    it('refuses a token Trello does not accept', async () => {
      failOn = () => json(401, 'invalid token');

      await expect(service.connect(WS, ME, 'bad')).rejects.toThrow(
        BadRequestException,
      );
      expect(connectionsRepository.save).not.toHaveBeenCalled();
    });

    it('drops the boards chosen with the previous account when the Trello account changes', async () => {
      connectionsRepository.findOne.mockResolvedValue(
        connection({ trelloMemberId: 'member-old' }),
      );

      await service.connect(WS, ME, USER_TOKEN);

      expect(targetsRepository.delete).toHaveBeenCalledWith({
        connectedUserId: ME,
      });
    });

    it('disconnecting removes the boards whose cards used this token', async () => {
      await service.disconnect(ME);

      expect(targetsRepository.delete).toHaveBeenCalledWith({
        connectedUserId: ME,
      });
      expect(connectionsRepository.delete).toHaveBeenCalledWith({
        userId: ME,
      });
    });
  });

  describe('status and recent', () => {
    it("shows the user's own account and the workspace's board", async () => {
      targetsRepository.findOne.mockResolvedValue(
        workspaceTarget({ connectedUserId: 'user-boss' }),
      );

      await expect(service.status(WS, ME)).resolves.toMatchObject({
        connected: true,
        username: 'saoussen',
        boardId: DEFAULT_BOARD,
        listName: 'To Do',
        targetConnectedByMe: false,
      });
    });

    it('counts only the tasks of the workspace', async () => {
      tasksRepository.count.mockResolvedValue(3);
      tasksRepository.find.mockResolvedValue([]);

      const recent = await service.recent(WS, ME, 5);

      expect(tasksRepository.count).toHaveBeenCalledWith({
        where: { workspaceId: WS, trelloCardId: expect.anything() },
      });
      expect(recent).toMatchObject({ connected: true, sentCount: 3 });
    });
  });
});
