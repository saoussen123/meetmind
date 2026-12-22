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
import type { WorkspaceContext } from '../workspaces/roles';
import {
  CurrentWorkspace,
  Roles,
  RolesGuard,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import { ReviewDto } from './dto/review.dto';
import {
  ExtractionService,
  type MeetingResults,
  type ReviewResult,
} from './extraction.service';

// The AI part of a meeting: /meetings/:id/extract, /results, /review.
// Every role reads the results; only the project manager runs the extraction and reviews.
@Controller('meetings')
@UseGuards(JwtAuthGuard, WorkspaceGuard, RolesGuard)
export class ExtractionController {
  constructor(private readonly extractionService: ExtractionService) {}

  // Runs in the background: the meeting goes "processing", then "to_review" or "error"
  @Post(':id/extract')
  @Roles('manager')
  @HttpCode(202)
  extract(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<Meeting> {
    return this.extractionService.requestExtraction(workspace.workspaceId, id);
  }

  @Get(':id/results')
  results(
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MeetingResults> {
    return this.extractionService.getResults(workspace.workspaceId, id);
  }

  @Post(':id/review')
  @Roles('manager')
  @HttpCode(200)
  review(
    @CurrentUser() user: AuthUser,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewDto,
  ): Promise<ReviewResult> {
    return this.extractionService.review(
      workspace.workspaceId,
      user.id,
      id,
      dto,
    );
  }
}
