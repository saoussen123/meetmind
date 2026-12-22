import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Workspace } from '../workspaces/workspace.entity';

// meeting_ready: a meeting waits for the project manager's review · task_assigned: an approved task
// is assigned to the user · workspace_joined: the user joined a workspace
export type NotificationType =
  'meeting_ready' | 'task_assigned' | 'workspace_joined';

// One event in the bell of the top bar, for one user in one workspace
@Entity('notifications')
@Index('IDX_notifications_user_workspace_createdAt', [
  'userId',
  'workspaceId',
  'createdAt',
])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Column({ type: 'uuid' })
  userId: string;

  @ManyToOne(() => Workspace, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace?: Workspace;

  @Column({ type: 'uuid' })
  workspaceId: string;

  @Column({ type: 'varchar', length: 40 })
  type: NotificationType;

  // The sentence shown, e.g. "New task assigned to you: Prepare the demo"
  @Column({ type: 'varchar', length: 400 })
  title: string;

  // Frontend path opened on click, e.g. /meetings/<id>/review
  @Column({ type: 'varchar', length: 500, nullable: true })
  link: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  readAt: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
