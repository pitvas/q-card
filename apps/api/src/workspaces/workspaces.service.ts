import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { generateDeviceToken, hashDeviceToken } from '../auth/device-token.js';
import type { Database } from '../db/connection.js';
import { DATABASE } from '../db/database.module.js';
import { devices, workspaces } from '../db/schema.js';

/** `last_active_at` обновляется не чаще раза в час на устройство (DECISIONS §8). */
export const ACTIVITY_INTERVAL_MS = 3_600_000;

export interface DeviceRecord {
  deviceId: string;
  workspaceId: string;
  lastSeenAt: Date;
}

@Injectable()
export class WorkspacesService {
  constructor(@Inject(DATABASE) private readonly db: Database) {}

  /** Новое гостевое пространство с одним устройством; токен возвращается один раз и не хранится. */
  async create(): Promise<string> {
    const token = generateDeviceToken();
    await this.db.transaction(async (tx) => {
      const [workspace] = await tx.insert(workspaces).values({}).returning({ id: workspaces.id });
      await tx
        .insert(devices)
        .values({ workspaceId: workspace.id, tokenHash: hashDeviceToken(token) });
    });
    return token;
  }

  async findDevice(token: string): Promise<DeviceRecord | null> {
    const [row] = await this.db
      .select({
        deviceId: devices.id,
        workspaceId: devices.workspaceId,
        lastSeenAt: devices.lastSeenAt,
      })
      .from(devices)
      .where(eq(devices.tokenHash, hashDeviceToken(token)))
      .limit(1);
    return row ?? null;
  }

  /** Отмечает активность устройства и пространства, если прошло больше часа с прошлой отметки. */
  async recordActivity(device: DeviceRecord, now = new Date()): Promise<void> {
    if (now.getTime() - device.lastSeenAt.getTime() < ACTIVITY_INTERVAL_MS) return;
    await this.db.transaction(async (tx) => {
      await tx.update(devices).set({ lastSeenAt: now }).where(eq(devices.id, device.deviceId));
      await tx
        .update(workspaces)
        .set({ lastActiveAt: now })
        .where(eq(workspaces.id, device.workspaceId));
    });
  }

  async getById(workspaceId: string): Promise<{ id: string; createdAt: Date }> {
    const [row] = await this.db
      .select({ id: workspaces.id, createdAt: workspaces.createdAt })
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);
    if (!row) throw new Error(`Workspace ${workspaceId} disappeared during the request`);
    return row;
  }
}
