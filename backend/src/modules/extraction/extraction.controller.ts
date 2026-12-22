import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import { Meeting } from '../meetings/meeting.entity';
import { ReviewDto } from './dto/review.dto';
import {
  ExtractionService,
  type MeetingResults,
  type ReviewResult,
} from './extraction.service';

// The AI part of a meeting: /meetings/:id/extract, /results, /review (owner only)
@Controller('meetings')
@UseGuards(JwtAuthGuard)
export class ExtractionController {
  constructor(private readonly extractionService: ExtractionService) {}

  // Runs in the background: the meeting goes "processing", then "to_review" or "error"
  @Post(':id/extract')
  @HttpCode(202)
  extract(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Meeting> {
    return this.extractionService.requestExtraction(user.id, id);
  }

  @Get(':id/results')
  results(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MeetingResults> {
    return this.extractionService.getResults(user.id, id);
  }

  @Post(':id/review')
  @HttpCode(200)
  review(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ): Promise<ReviewResult> {
    return this.extractionService.review(user.id, id, dto);
  }
}
