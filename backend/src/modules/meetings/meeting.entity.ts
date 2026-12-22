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
import { User } from '../users/user.entity';
import { Workspace } from '../workspaces/workspace.entity';
import type { Participant } from './participants';

export const MEETING_STATUSES = [
  'draft',
  'recording',
  'processing',
  'to_review',
  'done',
  'error',
] as const;

export type MeetingStatus = (typeof MEETING_STATUSES)[number];

// Spoken languages supported by the real-time transcription (ai-service)
export const MEETING_LANGUAGES = ['en', 'fr', 'ar'] as const;

export type MeetingLanguage = (typeof MEETING_LANGUAGES)[number];

@Entity('meetings')
export class Meeting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'enum', enum: MEETING_STATUSES, default: 'draft' })
  status: MeetingStatus;

  // Sent to the transcription when the recording starts
  @Column({ type: 'enum', enum: MEETING_LANGUAGES, default: 'en' })
  language: MeetingLanguage;

  // Planned day chosen by the user ("YYYY-MM-DD"), independent of the recording
  @Column({ type: 'date', nullable: true })
  meetingDate: string | null;

  // Typed by the user: a name, and an email to notify them of their tasks
  @Column({ type: 'jsonb', default: () => "'[]'" })
  participants: Participant[];

  // Written by the AI extraction (in the meeting language)
  @Column({ type: 'text', nullable: true })
  summary: string | null;

  // Why the last extraction failed (status "error"); null otherwise.
  // A recording that failed before anything was transcribed leaves it null.
  @Column({ type: 'varchar', length: 500, nullable: true })
  errorMessage: string | null;

  // Set when the live recording starts / stops
  @Column({ type: 'timestamptz', nullable: true })
  startedAt: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  endedAt: Date | null;

  @Column({ type: 'int', nullable: true })
  durationSeconds: number | null;

  // ===== Trello: where the approved tasks of this meeting go =====
  // Saved at the review, before the cards are sent: a retry reuses the same board

  @Column({ type: 'varchar', length: 64, nullable: true })
  trelloBoardId: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  trelloBoardName: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  trelloBoardUrl: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  trelloListId: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  trelloListName: string | null;

  // The workspace the meeting belongs to: every query is scoped to it (X-Workspace-Id)
  @ManyToOne(() => Workspace, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace?: Workspace;

  @Index()
  @Column({ type: 'uuid' })
  workspaceId: string;

  // Who created the meeting (a project manager of its workspace)
  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'createdById' })
  createdBy?: User;

  @Index()
  @Column({ type: 'uuid' })
  createdById: string;

  // timestamptz: plain "timestamp" columns are read back in the Node process
  // timezone and shift by the UTC offset when it differs from the database's
  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
