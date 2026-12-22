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
import { WORKSPACE_ROLES, type WorkspaceRole } from './roles';
import { Workspace } from './workspace.entity';

// A single-use link (FRONTEND_URL/invite/<token>) that adds its user to the workspace with this role
@Entity('workspace_invites')
export class WorkspaceInvite {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Workspace, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace?: Workspace;

  @Index()
  @Column({ type: 'uuid' })
  workspaceId: string;

  // 32 random bytes, base64url (43 characters)
  @Column({ type: 'varchar', length: 64, unique: true })
  token: string;

  @Column({ type: 'enum', enum: WORKSPACE_ROLES, default: 'member' })
  role: WorkspaceRole;

  // Set when the invite was emailed: only an account with this email can accept it
  @Column({ type: 'varchar', length: 254, nullable: true })
  email: string | null;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'createdById' })
  createdBy?: User;

  @Column({ type: 'uuid' })
  createdById: string;

  @Column({ type: 'timestamptz' })
  expiresAt: Date;

  @Column({ type: 'timestamptz', nullable: true })
  usedAt: Date | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'usedById' })
  usedBy?: User | null;

  @Column({ type: 'uuid', nullable: true })
  usedById: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
