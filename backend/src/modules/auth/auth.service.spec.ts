import {
  ConflictException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as bcrypt from 'bcrypt';
import { QueryFailedError } from 'typeorm';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let authService: AuthService;
  const usersService = {
    findByEmail: jest.fn(),
    findByEmailWithPassword: jest.fn(),
    create: jest.fn(),
  };
  const jwtService = { signAsync: jest.fn() };
  const workspacesService = {
    createPersonal: jest.fn(),
    acceptInvite: jest.fn(),
  };

  const dto = {
    email: 'feriel@example.com',
    password: 'Password1',
    firstName: 'Feriel',
    lastName: '',
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    jwtService.signAsync.mockResolvedValue('signed-token');
    usersService.create.mockImplementation((data: Partial<User>) =>
      Promise.resolve({ ...data, id: 'user-id', password: undefined }),
    );

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UsersService, useValue: usersService },
        { provide: JwtService, useValue: jwtService },
        { provide: WorkspacesService, useValue: workspacesService },
      ],
    }).compile();

    authService = module.get(AuthService);
  });

  it('hashes the password, creates the user and returns a token', async () => {
    usersService.findByEmail.mockResolvedValue(null);

    const result = await authService.register(dto);

    const created = usersService.create.mock.calls[0][0] as User;
    expect(created.password).not.toBe(dto.password);
    expect(await bcrypt.compare(dto.password, created.password as string)).toBe(
      true,
    );
    expect(created.lastName).toBeNull();
    // Every new account gets its own workspace, as its manager
    expect(workspacesService.createPersonal).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'user-id', firstName: 'Feriel' }),
    );

    expect(jwtService.signAsync).toHaveBeenCalledWith({
      sub: 'user-id',
      email: dto.email,
    });
    expect(result).toEqual({
      accessToken: 'signed-token',
      user: {
        id: 'user-id',
        email: dto.email,
        firstName: 'Feriel',
        lastName: null,
      },
    });
  });

  describe('sign-up from an invite link', () => {
    const INVITE = 'a'.repeat(43);

    beforeEach(() => usersService.findByEmail.mockResolvedValue(null));

    it('joins the invited workspace, without a personal workspace', async () => {
      workspacesService.acceptInvite.mockResolvedValue({
        workspaceId: 'invited-ws',
      });

      const result = await authService.register({ ...dto, invite: INVITE });

      expect(workspacesService.acceptInvite).toHaveBeenCalledWith(
        INVITE,
        expect.objectContaining({ id: 'user-id', email: dto.email }),
      );
      expect(workspacesService.createPersonal).not.toHaveBeenCalled();
      expect(result.joinedWorkspaceId).toBe('invited-ws');
    });

    it('falls back to a personal workspace when the invite cannot be used', async () => {
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      workspacesService.acceptInvite.mockRejectedValue(new Error('expired'));

      const result = await authService.register({ ...dto, invite: INVITE });

      expect(workspacesService.createPersonal).toHaveBeenCalledTimes(1);
      expect(result).not.toHaveProperty('joinedWorkspaceId');
    });

    it('ignores a malformed token', async () => {
      await authService.register({ ...dto, invite: 'bad token!' });

      expect(workspacesService.acceptInvite).not.toHaveBeenCalled();
      expect(workspacesService.createPersonal).toHaveBeenCalledTimes(1);
    });
  });

  it('rejects an email that is already used', async () => {
    usersService.findByEmail.mockResolvedValue({ id: 'existing' });

    await expect(authService.register(dto)).rejects.toThrow(ConflictException);
    expect(usersService.create).not.toHaveBeenCalled();
    expect(workspacesService.createPersonal).not.toHaveBeenCalled();
  });

  it('turns a unique-index violation into a conflict', async () => {
    usersService.findByEmail.mockResolvedValue(null);
    usersService.create.mockRejectedValue(
      new QueryFailedError(
        'INSERT',
        [],
        Object.assign(new Error(), { code: '23505' }),
      ),
    );

    await expect(authService.register(dto)).rejects.toThrow(ConflictException);
  });

  describe('login', () => {
    const credentials = { email: 'feriel@example.com', password: 'Password1' };

    const storedUser = async (password: string | null) => ({
      id: 'user-id',
      email: credentials.email,
      password: password && (await bcrypt.hash(password, 4)),
      firstName: 'Feriel',
      lastName: null,
    });

    it('returns a token and the user when the password is correct', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue(
        await storedUser(credentials.password),
      );

      const result = await authService.login(credentials);

      expect(jwtService.signAsync).toHaveBeenCalledWith({
        sub: 'user-id',
        email: credentials.email,
      });
      expect(result).toEqual({
        accessToken: 'signed-token',
        user: {
          id: 'user-id',
          email: credentials.email,
          firstName: 'Feriel',
          lastName: null,
        },
      });
    });

    it('rejects a wrong password', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue(
        await storedUser('OtherPassword1'),
      );

      await expect(authService.login(credentials)).rejects.toThrow(
        new UnauthorizedException('Invalid email or password'),
      );
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    });

    it('rejects an unknown email with the same message', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue(null);

      await expect(authService.login(credentials)).rejects.toThrow(
        new UnauthorizedException('Invalid email or password'),
      );
    });

    it('rejects a Google-only account (no password)', async () => {
      usersService.findByEmailWithPassword.mockResolvedValue(
        await storedUser(null),
      );

      await expect(authService.login(credentials)).rejects.toThrow(
        new UnauthorizedException('This account uses Google sign-in'),
      );
    });
  });
});
