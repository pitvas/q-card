import { UnauthorizedException } from '@nestjs/common';
import { WorkspacesService } from './workspaces.service.js';

describe('WorkspacesService.getById', () => {
  it('answers 401 workspace_not_found when the workspace vanished after the guard', async () => {
    const chain = { from: () => chain, where: () => chain, limit: async () => [] };
    const db = { select: () => chain };
    const service = new WorkspacesService(db as never);
    const error = await service.getById('gone').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as UnauthorizedException).getResponse()).toMatchObject({
      code: 'workspace_not_found',
    });
  });
});
