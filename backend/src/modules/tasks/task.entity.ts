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

// proposed: extracted by the AI, waiting for the review · rejected: refused during the review
// todo / in_progress / done: approved tasks (Trello comes later)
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

  // "YYYY-MM-DD"
  @Column({ type: 'date', nullable: true })
  dueDate: string | null;

  // The sentence of the transcript the task comes from
  @Column({ type: 'text' })
  sourceQuote: string;

  @Column({ type: 'enum', enum: TASK_STATUSES, default: 'proposed' })
  status: TaskStatus;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
