import { User } from 'firebase/auth';
import { authFetch } from '../lib/firebase';
import { LifeWorldState } from './lifeTypes';
import {
  SavedWorldRecord,
  WORLD_SNAPSHOT_LIMITS,
  buildWorldPayloadFields,
  clampRange,
  clampString,
  extractRestoredControls,
  sanitizeIncomingWorldBody,
  validateWorldSaveInput,
} from './worldSnapshots';

export {
  WORLD_SNAPSHOT_LIMITS as BLUEPRINT_LIMITS,
  buildWorldPayloadFields,
  clampRange,
  clampString,
  extractRestoredControls,
  sanitizeIncomingWorldBody,
  validateWorldSaveInput,
};
export type {
  SavedWorldControlsSnapshot,
  SavedWorldMetricsSnapshot,
  SavedWorldRecord,
} from './worldSnapshots';

async function readErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    if (data && typeof data.error === 'string' && data.error.length > 0) {
      return data.error;
    }
  } catch {
    // ignore invalid JSON error payloads
  }
  return fallback;
}

export async function ensureUserProfile(_user: User): Promise<void> {
  const res = await authFetch('/api/users/sync', {
    method: 'POST',
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to sync account.'));
  }
}

export async function listSavedWorlds(_uid: string): Promise<SavedWorldRecord[]> {
  const res = await authFetch('/api/worlds', {
    method: 'GET',
  });
  if (!res.ok) {
    throw new Error(
      await readErrorMessage(res, 'Failed to load saved cloud worlds.'),
    );
  }
  const data = (await res.json()) as { worlds?: SavedWorldRecord[] };
  return Array.isArray(data.worlds) ? data.worlds : [];
}

export async function saveNewWorld(
  user: User,
  name: string,
  notes: string,
  world: LifeWorldState,
): Promise<string> {
  const payload = buildWorldPayloadFields(user.uid, name, notes, world);
  const res = await authFetch('/api/worlds', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      biome: payload.biome,
      seed: payload.seed,
      notes: payload.notes,
      controls: payload.controls,
      metrics: payload.metrics,
    }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to save world.'));
  }
  const data = (await res.json()) as { world?: SavedWorldRecord };
  if (!data.world?.id) {
    throw new Error('Server did not return a saved world identifier.');
  }
  return data.world.id;
}

export async function updateExistingWorld(
  user: User,
  worldId: string,
  name: string,
  notes: string,
  world: LifeWorldState,
): Promise<void> {
  const payload = buildWorldPayloadFields(user.uid, name, notes, world);
  const res = await authFetch(`/api/worlds/${encodeURIComponent(worldId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      name: payload.name,
      biome: payload.biome,
      seed: payload.seed,
      notes: payload.notes,
      controls: payload.controls,
      metrics: payload.metrics,
    }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to update world.'));
  }
}

export async function deleteSavedWorld(worldId: string): Promise<void> {
  const res = await authFetch(`/api/worlds/${encodeURIComponent(worldId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, 'Unable to delete world.'));
  }
}
