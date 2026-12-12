import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { DeviceAuthGuard } from './auth/device-auth.guard.js';
import { EnvModule } from './config/env.module.js';
import { DatabaseModule } from './db/database.module.js';
import { DebugIpController } from './debug/debug-ip.controller.js';
import { HealthController } from './health/health.controller.js';
import { HealthService } from './health/health.service.js';
import { WorkspacesModule } from './workspaces/workspaces.module.js';

@Module({
  imports: [EnvModule, DatabaseModule, WorkspacesModule],
  controllers: [HealthController, DebugIpController],
  providers: [HealthService, { provide: APP_GUARD, useClass: DeviceAuthGuard }],
})
export class AppModule {}
