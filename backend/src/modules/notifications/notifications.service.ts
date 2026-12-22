import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { WorkspaceMember } from '../workspaces/workspace-member.entity';
import { Notification, type NotificationType } from './notification.entity';

// The bell shows the latest events only
const FEED_LIMIT = 10;

export type NotificationView = {
  id: string;
  type: NotificationType;
  title: string;
  link: string | null;
  read: boolean;
  createdAt: Date;
};

// GET /notifications
export type NotificationFeed = {
  unreadCount: number;
  items: NotificationView[];
};

type NewNotification = Pick<
  Notification,
  'userId' | 'workspaceId' | 'type' | 'title' | 'link'
>;

// The row written when a user joins a workspace (inside the invite's transaction, see WorkspacesService)
export const workspaceJoinedNotification = (
  userId: string,
  workspace: { id: string; name: string },
): NewNotification => ({
  userId,
  workspaceId: workspace.id,
  type: 'workspace_joined',
  title: `You were added to ${workspace.name}`,
  link: '/dashboard',
});

// The events of the bell in the top bar, per user and workspace
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    @InjectRepository(Notification)
    private readonly notificationsRepository: Repository<Notification>,
    @InjectRepository(WorkspaceMember)
    private readonly membersRepository: Repository<WorkspaceMember>,
  ) {}

  async feed(userId: string, workspaceId: string): Promise<NotificationFeed> {
    const [items, unreadCount] = await Promise.all([
      this.notificationsRepository.find({
        where: { userId, workspaceId },
        order: { createdAt: 'DESC' },
        take: FEED_LIMIT,
      }),
      this.notificationsRepository.count({
        where: { userId, workspaceId, readAt: IsNull() },
      }),
    ]);
    return {
      unreadCount,
      items: items.map((n) => ({
        id: n.id,
        type: n.type,
        title: n.title,
        link: n.link,
        read: n.readAt !== null,
        createdAt: n.createdAt,
      })),
    };
  }

  async markAllRead(
    userId: string,
    workspaceId: string,
    now = new Date(),
  ): Promise<void> {
    await this.notificationsRepository.update(
      { userId, workspaceId, readAt: IsNull() },
      { readAt: now },
    );
  }

  // The meeting's extraction is done: every project manager of the workspace can review it
  async meetingReady(
    workspaceId: string,
    meeting: { id: string; title: string },
  ): Promise<void> {
    await this.safely(async () => {
      const managers = await this.membersRepository.find({
        where: { workspaceId, role: 'manager' },
      });
      await this.add(
        managers.map((manager) => ({
          userId: manager.userId,
          workspaceId,
          type: 'meeting_ready' as const,
          title: `Meeting "${meeting.title}" is ready to review`,
          link: `/meetings/${meeting.id}/review`,
        })),
      );
    });
  }

  // Approved tasks linked to a member (assigneeUserId); the reviewer is not told about their own tasks
  async tasksAssigned(
    workspaceId: string,
    tasks: { title: string; assigneeUserId: string | null }[],
    reviewerId: string,
  ): Promise<void> {
    await this.safely(() =>
      this.add(
        tasks
          .filter(
            (task): task is { title: string; assigneeUserId: string } =>
              Boolean(task.assigneeUserId) &&
              task.assigneeUserId !== reviewerId,
          )
          .map((task) => ({
            userId: task.assigneeUserId,
            workspaceId,
            type: 'task_assigned' as const,
            title: `New task assigned to you: ${task.title}`,
            link: '/tasks',
          })),
      ),
    );
  }

  private async add(rows: NewNotification[]): Promise<void> {
    if (rows.length > 0) await this.notificationsRepository.insert(rows);
  }

  // A notification never fails the action that triggered it (the review, the extraction…)
  private async safely(write: () => Promise<void>): Promise<void> {
    try {
      await write();
    } catch (error) {
      this.logger.warn(
        `Notification not saved: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
