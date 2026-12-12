import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { AuthGuard } from './auth.guard';
import { WorkspaceAccessGuard } from '../common/workspace-access.guard';
import { PlatformAdminGuard } from '../common/platform-admin.guard';
import { PrismaModule } from '../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, AuthGuard, WorkspaceAccessGuard, PlatformAdminGuard],
  exports: [AuthService, AuthGuard, WorkspaceAccessGuard, PlatformAdminGuard],
})
export class AuthModule {}
