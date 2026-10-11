import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './user.entity';

export type CreateUserData = Pick<User, 'email' | 'password'> &
  Partial<Pick<User, 'firstName' | 'lastName'>>;

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly usersRepository: Repository<User>,
  ) {}

  findByEmail(email: string): Promise<User | null> {
    return this.usersRepository.findOneBy({ email });
  }

  async create(data: CreateUserData): Promise<User> {
    const user = await this.usersRepository.save(
      this.usersRepository.create(data),
    );
    // The password hash must never leave the service
    const { password: _password, ...safeUser } = user;
    return safeUser as User;
  }
}
