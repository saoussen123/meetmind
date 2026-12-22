import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../users/user.entity';

// One Trello account per user (the board where cards go is per workspace: WorkspaceTrelloTarget)
@Entity('trello_connections')
export class TrelloConnection {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @OneToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user?: User;

  // Unique: @OneToOne adds the unique constraint
  @Column({ type: 'uuid' })
  userId: string;

  // The user's Trello token, AES-256-GCM encrypted (trello-crypto.ts).
  // Never selected by default and never sent to the frontend.
  @Column({ type: 'text', select: false })
  tokenEncrypted: string;

  @Column({ type: 'varchar', length: 64 })
  trelloMemberId: string;

  @Column({ type: 'varchar', length: 100 })
  trelloUsername: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
