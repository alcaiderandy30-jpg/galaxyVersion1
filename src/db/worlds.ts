import { and, desc, eq } from 'drizzle-orm';
import type {
  SavedWorldControlsSnapshot,
  SavedWorldMetricsSnapshot,
} from '../life/worldSnapshots.ts';
import type { BiomePresetId } from '../life/lifeTypes.ts';
import { db } from './index.ts';
import { users, worlds } from './schema.ts';

export interface CloudSqlWorldInput {
  name: string;
  biome: BiomePresetId;
  seed: number;
  notes: string;
  controls: SavedWorldControlsSnapshot;
  metrics: SavedWorldMetricsSnapshot;
}

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName: string,
) {
  try {
    const now = new Date();
    const result = await db
      .insert(users)
      .values({ uid, email, displayName, updatedAt: now })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName, updatedAt: now },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function listWorldsForFirebaseUid(uid: string) {
  try {
    return await db
      .select({
        id: worlds.id,
        ownerUid: users.uid,
        name: worlds.name,
        biome: worlds.biome,
        seed: worlds.seed,
        notes: worlds.notes,
        controls: worlds.controls,
        metrics: worlds.metrics,
        createdAt: worlds.createdAt,
        updatedAt: worlds.updatedAt,
      })
      .from(worlds)
      .innerJoin(users, eq(worlds.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(worlds.updatedAt))
      .limit(25);
  } catch (error) {
    console.error('Database query failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function createWorldForFirebaseUid(
  uid: string,
  email: string,
  displayName: string,
  input: CloudSqlWorldInput,
) {
  try {
    const user = await getOrCreateUser(uid, email, displayName);
    const now = new Date();
    const [created] = await db
      .insert(worlds)
      .values({
        userId: user.id,
        name: input.name,
        biome: input.biome,
        seed: input.seed,
        notes: input.notes,
        controls: input.controls,
        metrics: input.metrics,
        createdAt: now,
        updatedAt: now,
      })
      .returning();
    return {
      ...created,
      ownerUid: uid,
    };
  } catch (error) {
    console.error('Database world insert failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function updateWorldForFirebaseUid(
  uid: string,
  worldId: number,
  input: CloudSqlWorldInput,
) {
  try {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (!owner) return null;

    const [updated] = await db
      .update(worlds)
      .set({
        name: input.name,
        biome: input.biome,
        seed: input.seed,
        notes: input.notes,
        controls: input.controls,
        metrics: input.metrics,
        updatedAt: new Date(),
      })
      .where(and(eq(worlds.id, worldId), eq(worlds.userId, owner.id)))
      .returning();
    if (!updated) return null;
    return {
      ...updated,
      ownerUid: uid,
    };
  } catch (error) {
    console.error('Database world update failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}

export async function deleteWorldForFirebaseUid(
  uid: string,
  worldId: number,
): Promise<boolean> {
  try {
    const [owner] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);
    if (!owner) return false;

    const deleted = await db
      .delete(worlds)
      .where(and(eq(worlds.id, worldId), eq(worlds.userId, owner.id)))
      .returning({ id: worlds.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database world delete failed:', error);
    throw new Error('Database query failed. Please try again later.', {
      cause: error,
    });
  }
}
