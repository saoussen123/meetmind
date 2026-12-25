import { Repository } from 'typeorm';
import type { Meeting } from '../meetings/meeting.entity';
import { Task, type TaskStatus } from './task.entity';

// A meeting of the lists (GET /meetings, GET /dashboard/summary) with its number of tasks
export type MeetingWithTaskCount = Meeting & { taskCount: number };

// to_review: the tasks proposed by the AI · any other status: every task except the rejected ones
export async function taskCountsByMeeting(
  tasksRepository: Repository<Task>,
  workspaceId: string,
  meetings: Pick<Meeting, 'id' | 'status'>[],
): Promise<Map<string, number>> {
  const counts = new Map(meetings.map((meeting) => [meeting.id, 0]));
  if (counts.size === 0) return counts;

  const rows = await tasksRepository
    .createQueryBuilder('task')
    .select('task.meetingId', 'meetingId')
    .addSelect('task.status', 'status')
    .addSelect('COUNT(*)::int', 'count')
    .where('task.workspaceId = :workspaceId', { workspaceId })
    .andWhere('task.meetingId IN (:...meetingIds)', {
      meetingIds: [...counts.keys()],
    })
    .andWhere('task.status <> :rejected', { rejected: 'rejected' })
    .groupBy('task.meetingId')
    .addGroupBy('task.status')
    .getRawMany<{ meetingId: string; status: TaskStatus; count: number }>();

  const toReview = new Set(
    meetings.filter((m) => m.status === 'to_review').map((m) => m.id),
  );
  for (const { meetingId, status, count } of rows) {
    if (toReview.has(meetingId) && status !== 'proposed') continue;
    counts.set(meetingId, (counts.get(meetingId) ?? 0) + count);
  }
  return counts;
}

export const withTaskCount = (
  meetings: Meeting[],
  counts: Map<string, number>,
): MeetingWithTaskCount[] =>
  meetings.map((meeting) =>
    Object.assign(meeting, { taskCount: counts.get(meeting.id) ?? 0 }),
  );
