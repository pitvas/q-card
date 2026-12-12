import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  authErrorSchema,
  createWorkspaceResponseSchema,
  currentWorkspaceResponseSchema,
} from '@q-card/shared';
import { eq, ne } from 'drizzle-orm';
import request from 'supertest';
import { hashDeviceToken } from '../src/auth/device-token.js';
import type { Database } from '../src/db/connection.js';
import { DATABASE } from '../src/db/database.module.js';
import { devices, workspaces } from '../src/db/schema.js';
import { createTestApp } from './create-test-app.js';

describe('Workspaces and device auth (e2e)', () => {
  let app: NestExpressApplication;
  let db: Database;

  beforeEach(async () => {
    app = await createTestApp();
    db = app.get<Database>(DATABASE);
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  async function createWorkspace(): Promise<string> {
    const response = await http().post('/api/workspaces').expect(201);
    return createWorkspaceResponseSchema.parse(response.body).token;
  }

  const current = (token?: string) => {
    const req = http().get('/api/workspaces/current');
    return token === undefined ? req : req.set('Authorization', `Bearer ${token}`);
  };

  it('creates a workspace and stores only the hash of the device token', async () => {
    const token = await createWorkspace();
    const rows = await db.select().from(devices);
    expect(rows).toHaveLength(1);
    expect(rows[0].tokenHash).toBe(hashDeviceToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('returns the workspace of the token', async () => {
    const token = await createWorkspace();
    const response = await current(token).expect(200);
    const body = currentWorkspaceResponseSchema.parse(response.body);
    const [device] = await db.select().from(devices);
    expect(body.id).toBe(device.workspaceId);
  });

  it('keeps workspaces apart', async () => {
    const first = currentWorkspaceResponseSchema.parse(
      (await current(await createWorkspace())).body,
    );
    const second = currentWorkspaceResponseSchema.parse(
      (await current(await createWorkspace())).body,
    );
    expect(first.id).not.toBe(second.id);
  });

  it.each([
    ['no header', undefined],
    ['a malformed header', 'Token abc'],
    ['a short token', 'Bearer short'],
  ])('rejects a request with %s as missing_token', async (_case, header) => {
    const req = http().get('/api/workspaces/current');
    const response = await (header ? req.set('Authorization', header) : req).expect(401);
    expect(authErrorSchema.parse(response.body).code).toBe('missing_token');
  });

  it('rejects a well-formed unknown token as workspace_not_found', async () => {
    await createWorkspace();
    const response = await current('b'.repeat(43)).expect(401);
    expect(authErrorSchema.parse(response.body).code).toBe('workspace_not_found');
  });

  it('rejects the token of a deleted workspace', async () => {
    const token = await createWorkspace();
    await db.delete(workspaces);
    expect(await db.select().from(devices)).toHaveLength(0);
    const response = await current(token).expect(401);
    expect(authErrorSchema.parse(response.body).code).toBe('workspace_not_found');
  });

  it('keeps health and workspace creation public', async () => {
    await http().get('/api/health').expect(200);
    await http().post('/api/workspaces').expect(201);
  });

  it('records activity at most once an hour per device', async () => {
    const token = await createWorkspace();
    await createWorkspace();
    const [device] = await db.select().from(devices).orderBy(devices.createdAt).limit(1);
    const [other] = await db.select().from(workspaces).where(ne(workspaces.id, device.workspaceId));
    const twoHoursAgo = new Date(Date.now() - 2 * 3_600_000);
    await db.update(devices).set({ lastSeenAt: twoHoursAgo }).where(eq(devices.id, device.id));
    await db
      .update(workspaces)
      .set({ lastActiveAt: twoHoursAgo })
      .where(eq(workspaces.id, device.workspaceId));

    await Promise.all([current(token).expect(200), current(token).expect(200)]);
    const [seen] = await db.select().from(devices).where(eq(devices.id, device.id));
    const [active] = await db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, device.workspaceId));
    const [untouched] = await db.select().from(workspaces).where(eq(workspaces.id, other.id));
    expect(untouched.lastActiveAt.getTime()).toBe(other.lastActiveAt.getTime());
    expect(seen.lastSeenAt.getTime()).toBeGreaterThan(twoHoursAgo.getTime());
    expect(active.lastActiveAt.getTime()).toBe(seen.lastSeenAt.getTime());

    await current(token).expect(200);
    const [again] = await db.select().from(devices).where(eq(devices.id, device.id));
    expect(again.lastSeenAt.getTime()).toBe(seen.lastSeenAt.getTime());
  });
});
