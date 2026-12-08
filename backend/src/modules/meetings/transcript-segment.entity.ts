import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Meeting } from './meeting.entity';

// A FINAL piece of transcript from Speechmatics: one speaker turn (partials are never saved)
@Entity('transcript_segments')
@Index(['meetingId', 'startTime'])
export class TranscriptSegment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ManyToOne(() => Meeting, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'meetingId' })
  meeting?: Meeting;

  @Column({ type: 'uuid' })
  meetingId: string;

  // "S1", "S2"… from speaker diarization; null when Speechmatics could not tell
  @Column({ type: 'varchar', length: 20, nullable: true })
  speaker: string | null;

  @Column({ type: 'text' })
  text: string;

  // Seconds from the start of the recording
  @Column({ type: 'double precision' })
  startTime: number;

  @Column({ type: 'double precision' })
  endTime: number;

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date;
}
