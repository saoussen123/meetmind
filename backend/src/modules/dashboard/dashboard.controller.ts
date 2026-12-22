import { Controller, Get, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { WorkspaceContext } from '../workspaces/roles';
import {
  CurrentWorkspace,
  WorkspaceGuard,
} from '../workspaces/workspace.guard';
import { DashboardService, type DashboardSummary } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard, WorkspaceGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  // Counts and short meeting lists of the active workspace for /dashboard (and the sidebar badge)
  @Get('summary')
  summary(
    @CurrentWorkspace() workspace: WorkspaceContext,
  ): Promise<DashboardSummary> {
    return this.dashboardService.summary(workspace.workspaceId);
  }
}
