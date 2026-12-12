import { Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import type { CreateWorkspaceResponse, CurrentWorkspaceResponse } from '@q-card/shared';
import { CurrentAuth, type DeviceAuth } from '../auth/current-auth.decorator.js';
import { Public } from '../auth/public.decorator.js';
import { GuestCreationLimit } from '../http/throttling.js';
import { WorkspacesService } from './workspaces.service.js';

@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspaces: WorkspacesService) {}

  /** Гостевое пространство при первом визите (DECISIONS §4). Лимит: 10 в час с IP (DECISIONS §8). */
  @Public()
  @GuestCreationLimit()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(): Promise<CreateWorkspaceResponse> {
    return { token: await this.workspaces.create() };
  }

  @Get('current')
  async current(@CurrentAuth() auth: DeviceAuth): Promise<CurrentWorkspaceResponse> {
    const workspace = await this.workspaces.getById(auth.workspaceId);
    return { id: workspace.id, createdAt: workspace.createdAt.toISOString() };
  }
}
