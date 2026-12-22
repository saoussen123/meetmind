import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from '../users/user.entity';
import { WORKSPACE_ROLES, type WorkspaceRole } from './roles';
import { Workspace } from './workspace.entity';

// A user in a workspace, with their role (one row per workspace and user)
@Entity('workspace_members')
@Unique(['workspaceId', 'userId'])
export class WorkspaceMember {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace?: Workspace;

  @Column({ type: 'uuid' })
  workspaceId: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  @Index()
  @Column({ type: 'uuid' })
  userId: string;

  @Column({ type: 'enum', enum: WORKSPACE_ROLES, default: 'member' })
  role: WorkspaceRole;

  @CreateDateColumn({ type: 'timestamptz' })
  joinedAt: Date;
}
