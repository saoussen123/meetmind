import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { UpdateSettingsDto } from './dto/update-settings.dto';
import { User } from './user.entity';

export type UserSettings = Pick<User, 'emailAssignees'>;

export type CreateUserData = Pick<User, 'email' | 'password'> &
  Partial<
    Pick<
      User,
      'firstName' | 'lastName' | 'provider' | 'providerId' | 'avatarUrl'
    >
  >;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ email });
  }

  // For login only: the password hash is hidden by default (select: false)
  findByEmailWithPassword(email: string): Promise<User | null> {
    return this.usersRepository
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email })
      .getOne();
  }

  findById(id: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ id });
  }

  findByProviderId(providerId: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ providerId });
  }

  async create(data: CreateUserData): Promise<User> {
    const user = await this.usersRepository.save(
      this.usersRepository.create(data),
    );
    // The password hash must never leave the service
    const { password: _password, ...safeUser } = user;
    return safeUser as User;
  }

  async settings(id: string): Promise<UserSettings> {
    const user = await this.usersRepository.findOneBy({ id });
    if (!user) throw new NotFoundException('User not found');
    return { emailAssignees: user.emailAssignees };
  }

  async updateSettings(
    id: string,
    dto: UpdateSettingsDto,
  ): Promise<UserSettings> {
    if (dto.emailAssignees !== undefined) {
      await this.usersRepository.update(id, {
        emailAssignees: dto.emailAssignees,
      });
    }
    return this.settings(id);
  }

  // Links a Google account to an existing user; the provider is left unchanged
  async linkGoogle(
    user: User,
    providerId: string,
    avatarUrl: string | null,
  ): Promise<User> {
    const changes = { providerId, avatarUrl: user.avatarUrl ?? avatarUrl };
    await this.usersRepository.update(user.id, changes);
    return Object.assign(user, changes);
  }
}
