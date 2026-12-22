import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Workspace } from '../workspaces/workspace.entity';

// Where a workspace's approved tasks become cards. The Trello token stays per user (trello_connections):
// connectedUserId is the project manager who chose the board, whose token sends the cards.
@Entity('workspace_trello_targets')
export class WorkspaceTrelloTarget {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // Unique: @OneToOne adds the unique constraint
  @OneToOne(() => Workspace, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'workspaceId' })
  workspace?: Workspace;

  @Column({ type: 'uuid' })
  workspaceId: string;

  @Column({ type: 'varchar', length: 64 })
  boardId: string;

  @Column({ type: 'varchar', length: 200 })
  boardName: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  boardUrl: string | null;

  @Column({ type: 'varchar', length: 64 })
  listId: string;

  @Column({ type: 'varchar', length: 200 })
  listName: string;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'connectedUserId' })
  connectedUser?: User;

  @Column({ type: 'uuid' })
  connectedUserId: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
