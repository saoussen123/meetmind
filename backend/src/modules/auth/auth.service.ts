import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { QueryFailedError } from 'typeorm';
import { User } from '../users/user.entity';
import { UsersService } from '../users/users.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

const SALT_ROUNDS = 10;
const UNIQUE_VIOLATION = '23505'; // PostgreSQL error code
const INVALID_CREDENTIALS = 'Invalid email or password';

export type AuthUser = Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>;

export type AuthResponse = {
  accessToken: string;
  user: AuthUser;
};

export type JwtPayload = { sub: string; email: string };

// What GoogleStrategy extracts from the Google profile
export type GoogleUserData = {
  providerId: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  avatarUrl: string | null;
};

@Injectable()
export class AuthService {
  constructor(
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly workspacesService: WorkspacesService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    if (await this.usersService.findByEmail(dto.email)) {
      throw new ConflictException('An account already exists with this email.');
    }

    const password = await bcrypt.hash(dto.password, SALT_ROUNDS);

    let user: User;
    try {
      user = await this.usersService.create({
        email: dto.email,
        password,
        firstName: dto.firstName || null,
        lastName: dto.lastName || null,
      });
    } catch (error) {
      // Two sign-ups with the same email at the same time: the unique index catches it
      if (
        error instanceof QueryFailedError &&
        (error.driverError as { code?: string }).code === UNIQUE_VIOLATION
      ) {
        throw new ConflictException(
          'An account already exists with this email.',
        );
      }
      throw error;
    }

    // Every account starts with its own workspace, as its project manager
    await this.workspacesService.createPersonal(user);
    return this.buildResponse(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    if (!user) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }
    if (!user.password) {
      throw new UnauthorizedException('This account uses Google sign-in');
    }
    if (!(await bcrypt.compare(dto.password, user.password))) {
      throw new UnauthorizedException(INVALID_CREDENTIALS);
    }

    return this.buildResponse(user);
  }

  async validateGoogleUser(data: GoogleUserData): Promise<User> {
    const byProvider = await this.usersService.findByProviderId(
      data.providerId,
    );
    if (byProvider) {
      return byProvider;
    }

    // Same email as a local account: link Google and keep provider 'local'
    const byEmail = await this.usersService.findByEmail(data.email);
    if (byEmail) {
      return this.usersService.linkGoogle(
        byEmail,
        data.providerId,
        data.avatarUrl,
      );
    }

    const user = await this.usersService.create({
      email: data.email,
      password: null,
      firstName: data.firstName,
      lastName: data.lastName,
      provider: 'google',
      providerId: data.providerId,
      avatarUrl: data.avatarUrl,
    });
    await this.workspacesService.createPersonal(user);
    return user;
  }

  // Shared by JwtStrategy (HTTP) and the recording gateway (WebSocket)
  async userFromPayload(payload: JwtPayload): Promise<AuthUser | null> {
    const user = await this.usersService.findById(payload.sub);
    return user ? this.toAuthUser(user) : null;
  }

  // For connections that cannot go through Passport (WebSocket handshake): null when invalid
  async verifyAccessToken(token: string): Promise<AuthUser | null> {
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    } catch {
      return null; // bad signature or expired
    }
    return this.userFromPayload(payload);
  }

  signToken(user: User): Promise<string> {
    const payload: JwtPayload = { sub: user.id, email: user.email };
    return this.jwtService.signAsync(payload);
  }

  toAuthUser(user: User): AuthUser {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
    };
  }

  private async buildResponse(user: User): Promise<AuthResponse> {
    return {
      accessToken: await this.signToken(user),
      user: this.toAuthUser(user),
    };
  }
}
