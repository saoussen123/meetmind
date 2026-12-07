import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import type { AuthUser } from '../auth/auth.service';
import { DashboardService, type DashboardSummary } from './dashboard.service';

@Controller('dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(private readonly dashboardService: DashboardService) {}

  // Counts and short meeting lists for /dashboard (and the sidebar badge)
  @Get('summary')
  summary(@CurrentUser() user: AuthUser): Promise<DashboardSummary> {
    return this.dashboardService.summary(user.id);
  }
}
