import { Module } from '@nestjs/common';
import { SecurityModule } from '../security/security.module';
import { RoutingService } from './routing.service';

@Module({
  imports: [SecurityModule],
  providers: [RoutingService],
  exports: [RoutingService],
})
export class RoutingModule {}
