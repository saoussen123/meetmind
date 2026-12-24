import {
  ConflictException,
  Injectable,
  Logger,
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

// The OAuth "state" sent to Google and back: signed, short-lived, and with its own audience so it
// can never be used as an access token (and an access token never as a state)
const GOOGLE_STATE_AUDIENCE = 'google-oauth-state';
const GOOGLE_STATE_TTL = '10m';
// An invite link token (43 base64url characters; same check as the invites routes)
const INVITE_TOKEN = /^[A-Za-z0-9_-]{20,64}$/;

type GoogleState = { invite?: string };

export type AuthUser = Pick<User, 'id' | 'email' | 'firstName' | 'lastName'>;

export type AuthResponse = {
  accessToken: string;
  user: AuthUser;
  // Sign-up from an invite link: the workspace just joined (absent when there was none to join)
  joinedWorkspaceId?: string;
};

// The user of a Google sign-in; joinedWorkspaceId: like AuthResponse, on the sign-up only
export type GoogleSignInUser = User & { joinedWorkspaceId?: string };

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
  private readonly logger = new Logger(AuthService.name);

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

    const joinedWorkspaceId = await this.startWorkspace(user, dto.invite);
    const response = await this.buildResponse(user);
    return joinedWorkspaceId ? { ...response, joinedWorkspaceId } : response;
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

  // GET /auth/google?invite=<token>: the state Google sends back to the callback
  createGoogleState(invite: unknown): Promise<string> {
    const payload: GoogleState =
      typeof invite === 'string' && INVITE_TOKEN.test(invite) ? { invite } : {};
    return this.jwtService.signAsync(payload, {
      audience: GOOGLE_STATE_AUDIENCE,
      expiresIn: GOOGLE_STATE_TTL,
    });
  }

  // The invite carried by the state; never throws (a missing, expired or forged state: no invite)
  async readGoogleState(state: unknown): Promise<{ invite: string | null }> {
    if (typeof state !== 'string' || !state) return { invite: null };
    try {
      const payload = await this.jwtService.verifyAsync<GoogleState>(state, {
        audience: GOOGLE_STATE_AUDIENCE,
      });
      return {
        invite:
          typeof payload.invite === 'string' &&
          INVITE_TOKEN.test(payload.invite)
            ? payload.invite
            : null,
      };
    } catch {
      return { invite: null };
    }
  }

  // invite: the token kept through the OAuth redirect, when the sign-in started on an invite page
  async validateGoogleUser(
    data: GoogleUserData,
    invite: string | null = null,
  ): Promise<GoogleSignInUser> {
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
    const joinedWorkspaceId = await this.startWorkspace(user, invite);
    return joinedWorkspaceId
      ? Object.assign(user, { joinedWorkspaceId })
      : user;
  }

  // The first workspace of a new account (email or Google sign-up).
  // Invited: the invited one, with the invite's role and no personal workspace; returns its id.
  // Otherwise: "<first name>'s workspace", as its project manager; returns null.
  private async startWorkspace(
    user: User,
    invite: string | null | undefined,
  ): Promise<string | null> {
    if (invite && INVITE_TOKEN.test(invite)) {
      const workspaceId = await this.joinInvitedWorkspace(invite, user);
      if (workspaceId) return workspaceId;
    }
    await this.workspacesService.createPersonal(user);
    return null;
  }

  // null when the invite cannot be used (expired, already used, sent to another email…): the new
  // account then gets a personal workspace, and the invite page explains what happened
  private async joinInvitedWorkspace(
    invite: string,
    user: User,
  ): Promise<string | null> {
    try {
      const joined = await this.workspacesService.acceptInvite(invite, user);
      return joined.workspaceId;
    } catch (error) {
      this.logger.warn(
        `Invite not accepted after sign-up (user ${user.id}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return null;
    }
  }

  // Shared by JwtStrategy (HTTP) and the recording gateway (WebSocket)
  async userFromPayload(payload: JwtPayload): Promise<AuthUser | null> {
    // A token without a user (e.g. an OAuth state) is never a session
    if (typeof payload.sub !== 'string' || !payload.sub) return null;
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
