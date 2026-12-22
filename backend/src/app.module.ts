import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseConfig } from './config/database.config';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { TrelloModule } from './modules/trello/trello.module';
import { AiClientModule } from './modules/ai-client/ai-client.module';
import { RecordingModule } from './modules/recording/recording.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { ExtractionModule } from './modules/extraction/extraction.module';
import { WorkspacesModule } from './modules/workspaces/workspaces.module';
import { NotificationsModule } from './modules/notifications/notifications.module';

@Module({
  imports: [
    // Loads backend/.env into process.env and ConfigService
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: databaseConfig,
    }),
    AuthModule,
    UsersModule,
    MeetingsModule,
    TasksModule,
    TrelloModule,
    AiClientModule,
    RecordingModule,
    DashboardModule,
    ExtractionModule,
    WorkspacesModule,
    NotificationsModule,
  ],
})
export class AppModule {}
