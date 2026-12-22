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

// One Trello account per user, and the list where approved tasks become cards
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

  // Chosen on /settings: null until the user picks a board and a list
  @Column({ type: 'varchar', length: 64, nullable: true })
  boardId: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  boardName: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  boardUrl: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  listId: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  listName: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date;
}
