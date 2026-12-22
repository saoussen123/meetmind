import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export type AuthProvider = 'local' | 'google';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true })
  email: string;

  // bcrypt hash, never returned by default queries. Null for Google-only accounts.
  @Column({ type: 'varchar', nullable: true, select: false })
  password: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  firstName: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  lastName: string | null;

  // Stays 'local' when Google is linked to an existing account, so password login still works
  @Column({ type: 'enum', enum: ['local', 'google'], default: 'local' })
  provider: AuthProvider;

  // Google account id, set when the user signs in with Google
  @Column({ type: 'varchar', nullable: true })
  providerId: string | null;

  @Column({ type: 'varchar', nullable: true })
  avatarUrl: string | null;

  // "Developer", "Designer"…: shown in the members list, gives no permission (roles do)
  @Column({ type: 'varchar', length: 50, nullable: true })
  jobTitle: string | null;

  // Settings: email each assignee when the user approves tasks
  @Column({ type: 'boolean', default: true })
  emailAssignees: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
