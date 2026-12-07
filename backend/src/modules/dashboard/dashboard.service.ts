import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { And, LessThan, MoreThanOrEqual, Repository } from 'typeorm';
import { Meeting } from '../meetings/meeting.entity';

// Lists on the dashboard show at most this many meetings
export const DASHBOARD_LIST_LIMIT = 5;

export type DashboardSummary = {
  meetingsThisMonth: number;
  meetingsLastMonth: number;
  toReviewCount: number;
  needsReview: Meeting[]; // status to_review, newest first
  recentMeetings: Meeting[]; // any status, newest first
};

// Start of the current and of the previous calendar month, in the server's time zone
export function monthStarts(now: Date): { thisMonth: Date; lastMonth: Date } {
  return {
    thisMonth: new Date(now.getFullYear(), now.getMonth(), 1),
    // Month -1 of January is December of the previous year
    lastMonth: new Date(now.getFullYear(), now.getMonth() - 1, 1),
  };
}

// Only the current user's meetings, like MeetingsService
@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Meeting)
    private readonly meetingsRepository: Repository<Meeting>,
  ) {}

  async summary(userId: string, now = new Date()): Promise<DashboardSummary> {
    const { thisMonth, lastMonth } = monthStarts(now);
    const mine = { createdById: userId };

    const [
      meetingsThisMonth,
      meetingsLastMonth,
      toReviewCount,
      needsReview,
      recentMeetings,
    ] = await Promise.all([
      this.meetingsRepository.count({
        where: { ...mine, createdAt: MoreThanOrEqual(thisMonth) },
      }),
      this.meetingsRepository.count({
        where: {
          ...mine,
          createdAt: And(MoreThanOrEqual(lastMonth), LessThan(thisMonth)),
        },
      }),
      this.meetingsRepository.count({
        where: { ...mine, status: 'to_review' },
      }),
      this.meetingsRepository.find({
        where: { ...mine, status: 'to_review' },
        order: { createdAt: 'DESC' },
        take: DASHBOARD_LIST_LIMIT,
      }),
      this.meetingsRepository.find({
        where: mine,
        order: { createdAt: 'DESC' },
        take: DASHBOARD_LIST_LIMIT,
      }),
    ]);

    return {
      meetingsThisMonth,
      meetingsLastMonth,
      toReviewCount,
      needsReview,
      recentMeetings,
    };
  }
}
