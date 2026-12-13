import { Body, Controller, Get, HttpCode, Param, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { BillingService } from './billing.service';
import {
  CancelSubscriptionDto,
  ChangePlanDto,
  SimulatorCallbackDto,
  SubscribeDto,
  TopUpDto,
} from './billing.dto';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { MinRole } from '../common/decorators/min-role.decorator';
import { CurrentAuth, CurrentWorkspace } from '../common/decorators/current.decorators';
import { Public } from '../common/decorators/public.decorator';
import type { AuthContext, WorkspaceContext } from '../auth/auth.types';

@ApiTags('billing')
@UseGuards(WorkspaceAccessGuard)
@Controller('workspaces/:workspaceId/billing')
export class BillingController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  summary(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.billing.summary(workspace.id);
  }

  @Get('plans')
  plans() {
    return this.billing.plans();
  }

  @Get('subscription')
  subscription(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.billing.subscription(workspace.id);
  }

  @MinRole('ADMIN')
  @Post('subscribe')
  subscribe(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: SubscribeDto,
  ) {
    return this.billing.subscribe({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('ADMIN')
  @Post('change-plan')
  changePlan(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: ChangePlanDto,
  ) {
    return this.billing.changePlan({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }

  @MinRole('ADMIN')
  @Post('cancel')
  cancel(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: CancelSubscriptionDto,
  ) {
    return this.billing.cancel(
      { userId: auth.user.id, workspaceId: workspace.id },
      dto.immediate === true,
    );
  }

  @Get('invoices')
  invoices(@CurrentWorkspace() workspace: WorkspaceContext) {
    return this.billing.invoices(workspace.id);
  }

  @MinRole('ADMIN')
  @Post('invoices/:invoiceId/pay')
  payInvoice(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Param('invoiceId') invoiceId: string,
  ) {
    return this.billing.payInvoice({ userId: auth.user.id, workspaceId: workspace.id }, invoiceId);
  }

  @MinRole('ADMIN')
  @Post('topups')
  topUp(
    @CurrentAuth() auth: AuthContext,
    @CurrentWorkspace() workspace: WorkspaceContext,
    @Body() dto: TopUpDto,
  ) {
    return this.billing.topUp({ userId: auth.user.id, workspaceId: workspace.id }, dto);
  }
}

@ApiTags('payments')
@Controller('payments/simulator')
export class PaymentSimulatorController {
  constructor(private readonly billing: BillingService) {}

  @Public()
  @Post('callback')
  @HttpCode(200)
  callback(@Body() dto: SimulatorCallbackDto) {
    return this.billing.simulatorCallback(dto);
  }
}
