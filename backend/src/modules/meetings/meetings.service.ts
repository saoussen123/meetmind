import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { Meeting } from './meeting.entity';

// Every method takes the current user's id: a meeting is only visible to its creator
@Injectable()
export class MeetingsService {
  constructor(
    @InjectRepository(Meeting)
    private readonly meetingsRepository: Repository<Meeting>,
  ) {}

  findAll(userId: string): Promise<Meeting[]> {
    return this.meetingsRepository.find({
      where: { createdById: userId },
      order: { createdAt: 'DESC' },
    });
  }

  // Someone else's meeting is a 404 too: its existence is not revealed
  async findOne(userId: string, id: string): Promise<Meeting> {
    const meeting = await this.meetingsRepository.findOneBy({
      id,
      createdById: userId,
    });
    if (!meeting) {
      throw new NotFoundException('Meeting not found');
    }
    return meeting;
  }

  create(userId: string, dto: CreateMeetingDto): Promise<Meeting> {
    return this.meetingsRepository.save(
      this.meetingsRepository.create({
        title: dto.title,
        status: 'draft',
        createdById: userId,
      }),
    );
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateMeetingDto,
  ): Promise<Meeting> {
    const meeting = await this.findOne(userId, id);
    if (dto.title !== undefined) meeting.title = dto.title;
    if (dto.status !== undefined) meeting.status = dto.status;
    return this.meetingsRepository.save(meeting);
  }

  async remove(userId: string, id: string): Promise<void> {
    const meeting = await this.findOne(userId, id);
    await this.meetingsRepository.remove(meeting);
  }
}
