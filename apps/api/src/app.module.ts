import { Module } from '@nestjs/common';
import { EnvModule } from './config/env.module.js';
import { DatabaseModule } from './db/database.module.js';
import { DebugIpController } from './debug/debug-ip.controller.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';

@Module({
  imports: [EnvModule, DatabaseModule],
  controllers: [HealthController, DebugIpController],
  providers: [HealthService],
})
export class AppModule {}
