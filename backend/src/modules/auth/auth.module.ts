import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule, JwtModuleOptions } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { UsersModule } from '../users/users.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { GoogleAuthGuard } from './google-auth.guard';
import { GoogleStrategy, isGoogleEnabled } from './google.strategy';
import { JwtStrategy } from './jwt.strategy';

@Module({
  imports: [
    UsersModule,
    WorkspacesModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService): JwtModuleOptions => ({
        secret: config.getOrThrow<string>('JWT_SECRET'),
        signOptions: {
          expiresIn: config.get('JWT_EXPIRES_IN', '7d'),
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    AuthService,
    JwtStrategy,
    GoogleAuthGuard,
    // Registered only when both Google keys are set
    {
      provide: GoogleStrategy,
      inject: [ConfigService, AuthService],
      useFactory: (config: ConfigService, authService: AuthService) => {
        if (!isGoogleEnabled(config)) {
          new Logger('AuthModule').warn(
            'Google SSO disabled: missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET',
          );
          return null;
        }
        return new GoogleStrategy(config, authService);
      },
    },
  ],
  // verifyAccessToken is used by the recording gateway
  exports: [AuthService],
})
export class AuthModule {}
