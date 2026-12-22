import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';

// A decision the AI found in the transcript (read-only for the user)
@Entity('decisions')
@Index(['meetingId', 'position'])
export class Decision {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Meeting, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'meetingId' })
  meeting?: Meeting;

  @Column({ type: 'uuid' })
  meetingId: string;

  // Order of the AI result
  @Column({ type: 'int' })
  position: number;

  @Column({ type: 'text' })
  text: string;

  // The sentence of the transcript the decision comes from
  @Column({ type: 'text' })
  sourceQuote: string;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
