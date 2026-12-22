import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';
import { User } from '../users/user.entity';
import { Workspace } from '../workspaces/workspace.entity';

// proposed: extracted by the AI, waiting for the review · rejected: refused during the review
// todo / in_progress / done: approved tasks (sent to Trello when the user connected it)
export const TASK_STATUSES = [
  'proposed',
  'todo',
  'in_progress',
  'done',
  'rejected',
] as const;

export type TaskStatus = (typeof TASK_STATUSES)[number];

// The statuses of an approved task: the only ones shown on /tasks and editable there
export const APPROVED_TASK_STATUSES = ['todo', 'in_progress', 'done'] as const;
export type ApprovedTaskStatus = (typeof APPROVED_TASK_STATUSES)[number];

@Entity('tasks')
@Index(['meetingId', 'position'])
export class Task {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Meeting, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'meetingId' })
  meeting?: Meeting;

  @Column({ type: 'uuid' })
  meetingId: string;

  // Always the meeting's workspace (set when the AI proposals are saved): every query is scoped to it
  @ManyToOne(() => Workspace, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace?: Workspace;

  @Index()
  @Column({ type: 'uuid' })
  workspaceId: string;

  // Index of the task in the AI proposals: the ai-service's review (POST /resume) refers to it
  @Column({ type: 'int' })
  position: number;

  @Column({ type: 'varchar', length: 300 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  assigneeName: string | null;

  @Column({ type: 'varchar', length: 254, nullable: true })
  assigneeEmail: string | null;

  // The workspace member the assignee was matched to on approval: a "Member" may change the status
  // of these tasks only. Null when the assignee is not a member (or nobody).
  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigneeUserId' })
  assigneeUser?: User | null;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  assigneeUserId: string | null;

  // "YYYY-MM-DD"
  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  // The sentence of the transcript the task comes from
  @Column({ type: 'text' })
  sourceQuote: string;

  @Column({ type: 'enum', enum: TASK_STATUSES, default: 'proposed' })
  status: TaskStatus;

  // ===== Trello (set when the approved task becomes a card) =====

  // Not null = already sent: never sent twice
  @Column({ type: 'varchar', length: 64, nullable: true })
  trelloCardId: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  trelloCardUrl: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  sentToTrelloAt: Date | null;

  // Why the last send failed (cleared on success)
  @Column({ type: 'text', nullable: true })
  trelloError: string | null;

  // ===== Email to the assignee (after the approval) =====

  // Not null = the assignee was emailed: never emailed twice
  @Column({ type: 'timestamptz', nullable: true })
  notifiedAt: Date | null;

  // Why the last email failed (cleared on success)
  @Column({ type: 'text', nullable: true })
  notifyError: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
