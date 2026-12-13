import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PlatformAdminGuard } from '../common/platform-admin.guard';
import { CurrentAuth } from '../common/decorators/current.decorators';
import type { AuthContext } from '../auth/auth.types';
import { BillingService } from './billing.service';
import { CreatePlanDto, ManualPaymentDto, RefundPaymentDto, UpdatePlanDto } from './billing.dto';

@ApiTags('admin')
@UseGuards(PlatformAdminGuard)
@Controller('admin')
export class BillingAdminController {
  constructor(private readonly billing: BillingService) {}

  @Get('plans')
  plans() {
    return this.billing.adminPlans();
  }

  @Post('plans')
  createPlan(@Body() dto: CreatePlanDto) {
    return this.billing.createPlan(dto);
  }

  @Patch('plans/:planId')
  updatePlan(@Param('planId') planId: string, @Body() dto: UpdatePlanDto) {
    return this.billing.updatePlan(planId, dto);
  }

  @Post('billing/workspaces/:workspaceId/manual-payments')
  manualPayment(
    @CurrentAuth() auth: AuthContext,
    @Param('workspaceId') workspaceId: string,
    @Body() dto: ManualPaymentDto,
  ) {
    return this.billing.manualPayment({ userId: auth.user.id }, workspaceId, dto);
  }

  @Post('billing/payments/:paymentId/refund')
  refund(
    @CurrentAuth() auth: AuthContext,
    @Param('paymentId') paymentId: string,
    @Body() dto: RefundPaymentDto,
  ) {
    return this.billing.refundPayment({ userId: auth.user.id }, paymentId, dto.amountIrr);
  }

  @Post('billing/run-renewals')
  renewals() {
    return this.billing.runRenewals();
  }
}
