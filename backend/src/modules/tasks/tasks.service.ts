import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FindOptionsWhere,
  ILike,
  In,
  IsNull,
  LessThan,
  Repository,
} from 'typeorm';
import { localDay } from '../../common/dates';
import { matchMember } from '../workspaces/assignee-match';
import type { WorkspaceRole } from '../workspaces/roles';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { ListTasksQueryDto } from './dto/list-tasks.query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { APPROVED_TASK_STATUSES, Task } from './task.entity';
import type { ApprovedTaskStatus, TaskStatus } from './task.entity';

// A task as GET /tasks and PATCH /tasks/:id return it
export type TaskView = {
  id: string;
  title: string;
  description: string | null;
  assigneeName: string | null;
  assigneeEmail: string | null;
  // The workspace member it is assigned to: a "Member" may change the status of their own tasks only
  assigneeUserId: string | null;
  dueDate: string | null; // YYYY-MM-DD
  status: TaskStatus;
  sourceQuote: string;
  createdAt: Date;
  // Trello: the card once sent, or why the last send failed
  trelloCardUrl: string | null;
  sentToTrelloAt: Date | null;
  trelloError: string | null;
  // Email to the assignee: when it was sent, or why it failed
  notifiedAt: Date | null;
  notifyError: string | null;
  // date: the planned day, else when the recording started, else when the meeting was created
  meeting: { id: string; title: string; date: string };
};

export type TasksSummary = {
  todo: number;
  inProgress: number;
  done: number;
  overdue: number;
};

// Overdue: a due date before today, and not done yet
const OPEN_STATUSES: ApprovedTaskStatus[] = ['todo', 'in_progress'];

export function isOverdue(
  task: Pick<Task, 'dueDate' | 'status'>,
  today: string,
): boolean {
  return (
    task.dueDate !== null && task.dueDate < today && task.status !== 'done'
  );
}

// Overdue first, then by due date (no date last), then the oldest first
export function compareTasks(today: string) {
  return (a: Task, b: Task): number => {
    const overdue = Number(isOverdue(b, today)) - Number(isOverdue(a, today));
    if (overdue !== 0) return overdue;
    if (a.dueDate !== b.dueDate) {
      if (a.dueDate === null) return 1;
      if (b.dueDate === null) return -1;
      return a.dueDate < b.dueDate ? -1 : 1;
    }
    return a.createdAt.getTime() - b.createdAt.getTime();
  };
}

// % and _ are wildcards in LIKE: a search for "50%" must match the text "50%"
function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => '\\' + c);
}

export function toView(task: Task): TaskView {
  const meeting = task.meeting!;
  return {
    id: task.id,
    title: task.title,
    description: task.description,
    assigneeName: task.assigneeName,
    assigneeEmail: task.assigneeEmail,
    assigneeUserId: task.assigneeUserId ?? null,
    dueDate: task.dueDate,
    status: task.status,
    sourceQuote: task.sourceQuote,
    createdAt: task.createdAt,
    trelloCardUrl: task.trelloCardUrl,
    sentToTrelloAt: task.sentToTrelloAt,
    trelloError: task.trelloError,
    notifiedAt: task.notifiedAt,
    notifyError: task.notifyError,
    meeting: {
      id: meeting.id,
      title: meeting.title,
      date:
        meeting.meetingDate ??
        (meeting.startedAt ?? meeting.createdAt).toISOString(),
    },
  };
}

// Who changes a task, and their role in its workspace
export type TaskActor = { userId: string; role: WorkspaceRole };

export const OWN_TASKS_ONLY =
  'You can only change the status of the tasks assigned to you.';

// The approved tasks (todo, in_progress, done) of the active workspace's meetings.
// Proposed and rejected tasks only exist on the meeting's review.
@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task)
    private readonly tasksRepository: Repository<Task>,
    private readonly workspaces: WorkspacesService,
  ) {}

  // query.mine: only the tasks assigned to currentUserId ("My tasks")
  async findAll(
    workspaceId: string,
    query: ListTasksQueryDto = {},
    now = new Date(),
    currentUserId?: string,
  ): Promise<TaskView[]> {
    const today = localDay(now);

    let statuses: ApprovedTaskStatus[] = query.status
      ? [query.status]
      : [...APPROVED_TASK_STATUSES];
    if (query.overdue) {
      statuses = statuses.filter((s) => OPEN_STATUSES.includes(s));
      if (statuses.length === 0) return []; // a done task is never overdue
    }

    const base: FindOptionsWhere<Task> = {
      workspaceId,
      status: In(statuses),
    };
    if (query.mine) {
      if (!currentUserId) return [];
      base.assigneeUserId = currentUserId;
    }
    if (query.overdue) base.dueDate = LessThan(today);
    if (query.meetingId) base.meetingId = query.meetingId;
    if (query.search) base.title = ILike(`%${escapeLike(query.search)}%`);

    // The assignee is a name or an email: one condition each (OR)
    let where: FindOptionsWhere<Task>[] = [base];
    if (query.assignee) {
      if (query.assignee.toLowerCase() === 'unassigned') {
        where = [{ ...base, assigneeName: IsNull(), assigneeEmail: IsNull() }];
      } else {
        const assignee = ILike(escapeLike(query.assignee));
        where = [
          { ...base, assigneeName: assignee },
          { ...base, assigneeEmail: assignee },
        ];
      }
    }

    const tasks = await this.tasksRepository.find({
      where,
      relations: { meeting: true },
    });
    return tasks.sort(compareTasks(today)).map(toView);
  }

  async summary(workspaceId: string, now = new Date()): Promise<TasksSummary> {
    const mine = { workspaceId };
    const [todo, inProgress, done, overdue] = await Promise.all([
      this.tasksRepository.count({ where: { ...mine, status: 'todo' } }),
      this.tasksRepository.count({ where: { ...mine, status: 'in_progress' } }),
      this.tasksRepository.count({ where: { ...mine, status: 'done' } }),
      this.tasksRepository.count({
        where: {
          ...mine,
          status: In(OPEN_STATUSES),
          dueDate: LessThan(localDay(now)),
        },
      }),
    ]);
    return { todo, inProgress, done, overdue };
  }

  // manager: any field of any task · member: only the status, of a task assigned to them · viewer: nothing
  async update(
    workspaceId: string,
    id: string,
    dto: UpdateTaskDto,
    actor: TaskActor,
  ): Promise<TaskView> {
    // Another workspace's task is a 404 too, like a meeting
    const task = await this.tasksRepository.findOne({
      where: { id, workspaceId },
      relations: { meeting: true },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (actor.role === 'viewer') {
      throw new ForbiddenException('Observers cannot change tasks.');
    }
    if (actor.role === 'member') {
      const onlyStatus = Object.entries(dto).every(
        ([field, value]) => field === 'status' || value === undefined,
      );
      if (!onlyStatus) {
        throw new ForbiddenException(
          'Only the project manager can edit a task: you can change the status of your own tasks.',
        );
      }
      if (task.assigneeUserId !== actor.userId) {
        throw new ForbiddenException(OWN_TASKS_ONLY);
      }
    }
    if (!(APPROVED_TASK_STATUSES as readonly string[]).includes(task.status)) {
      throw new BadRequestException(
        'Only approved tasks can be changed: review the meeting first.',
      );
    }
    if (Object.values(dto).every((value) => value === undefined)) {
      throw new BadRequestException('Nothing to update.');
    }

    if (dto.status !== undefined) task.status = dto.status;
    if (dto.title !== undefined) task.title = dto.title;
    if (dto.assigneeName !== undefined) task.assigneeName = dto.assigneeName;
    if (dto.assigneeEmail !== undefined) task.assigneeEmail = dto.assigneeEmail;
    if (dto.dueDate !== undefined) task.dueDate = dto.dueDate;
    // A new assignee: matched again against the members
    if (dto.assigneeName !== undefined || dto.assigneeEmail !== undefined) {
      task.assigneeUserId = matchMember(
        task.assigneeName,
        task.assigneeEmail,
        await this.workspaces.directory(workspaceId),
      );
    }

    return toView(await this.tasksRepository.save(task));
  }
}
