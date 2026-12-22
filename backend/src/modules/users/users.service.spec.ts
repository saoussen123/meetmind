import { NotFoundException } from '@nestjs/common';
import type { Repository } from 'typeorm';
import type { User } from './user.entity';
import { splitName, UsersService } from './users.service';

const adaRow = {
  id: 'user-ada',
  email: 'ada@example.com',
  firstName: 'Ada' as string | null,
  lastName: 'Lovelace' as string | null,
  jobTitle: 'Engineer',
  provider: 'local' as User['provider'],
  providerId: null as string | null,
};
const ada = adaRow as User;
// Ada's row with some columns changed (a plain object, like the ones TypeORM returns)
const adaWith = (changes: Partial<typeof adaRow>) =>
  ({ ...adaRow, ...changes }) as User;

describe('UsersService (profile)', () => {
  let rows: Record<string, User>;
  let repository: { findOneBy: jest.Mock; update: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    rows = { [ada.id]: adaWith({}) };
    repository = {
      findOneBy: jest.fn(({ id }: { id: string }) =>
        Promise.resolve(rows[id] ? Object.assign({}, rows[id]) : null),
      ),
      update: jest.fn((id: string, changes: Partial<User>) => {
        rows[id] = Object.assign({}, rows[id], changes);
        return Promise.resolve({ affected: 1 });
      }),
    };
    service = new UsersService(repository as unknown as Repository<User>);
  });

  it('splits a name into first and last name', () => {
    expect(splitName('  Ada   King  Lovelace ')).toEqual({
      firstName: 'Ada',
      lastName: 'King Lovelace',
    });
    expect(splitName('Ada')).toEqual({ firstName: 'Ada', lastName: null });
  });

  it('updates the name of the given user only and returns the profile', async () => {
    const saved = await service.updateProfile(ada.id, { name: 'Grace Hopper' });
    expect(repository.update).toHaveBeenCalledTimes(1);
    expect(repository.update).toHaveBeenCalledWith(ada.id, {
      firstName: 'Grace',
      lastName: 'Hopper',
    });
    expect(saved).toEqual({
      id: ada.id,
      email: ada.email,
      firstName: 'Grace',
      lastName: 'Hopper',
      name: 'Grace Hopper',
      jobTitle: 'Engineer',
      googleSignIn: false,
    });
  });

  it('changes name and job title together, and nothing when nothing is sent', async () => {
    await service.updateProfile(ada.id, { name: 'Ada', jobTitle: null });
    expect(repository.update).toHaveBeenCalledWith(ada.id, {
      firstName: 'Ada',
      lastName: null,
      jobTitle: null,
    });
    repository.update.mockClear();
    await service.updateProfile(ada.id, {});
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('flags the accounts that sign in with Google', async () => {
    rows[ada.id] = adaWith({ providerId: 'google-123' });
    expect((await service.profile(ada.id)).googleSignIn).toBe(true);
    rows[ada.id] = adaWith({ provider: 'google', providerId: 'g' });
    expect((await service.profile(ada.id)).googleSignIn).toBe(true);
  });

  it('falls back to the email when there is no name, 404 for an unknown user', async () => {
    rows[ada.id] = adaWith({ firstName: null, lastName: null });
    expect((await service.profile(ada.id)).name).toBe(ada.email);
    await expect(service.profile('nobody')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
