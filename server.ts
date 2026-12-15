import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createWorldForFirebaseUid,
  deleteWorldForFirebaseUid,
  getOrCreateUser,
  listWorldsForFirebaseUid,
  updateWorldForFirebaseUid,
} from './src/db/worlds.ts';
import { sanitizeIncomingWorldBody } from './src/life/worldSnapshots.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '256kb' }));

app.post('/api/users/sync', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : '';
    const user = await getOrCreateUser(uid, email, displayName);
    res.json({
      user: {
        uid: user.uid,
        email: user.email,
        displayName: user.displayName,
      },
    });
  } catch (error: unknown) {
    console.error('Failed to sync user:', error);
    const message =
      error instanceof Error ? error.message : 'Unable to sync account.';
    res.status(500).json({ error: message });
  }
});

app.get('/api/worlds', requireAuth, async (req: AuthRequest, res) => {
  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : '';
    await getOrCreateUser(uid, email, displayName);
    const rows = await listWorldsForFirebaseUid(uid);
    res.json({
      worlds: rows.map((row) => ({
        id: String(row.id),
        ownerId: row.ownerUid,
        name: row.name,
        biome: row.biome,
        seed: row.seed,
        notes: row.notes,
        controls: row.controls,
        metrics: row.metrics,
        updatedAtMs:
          row.updatedAt instanceof Date ? row.updatedAt.getTime() : Date.now(),
      })),
    });
  } catch (error: unknown) {
    console.error('Failed to fetch worlds:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to load saved worlds.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/worlds', requireAuth, async (req: AuthRequest, res) => {
  const parsed = sanitizeIncomingWorldBody(req.body);
  if (!parsed.valid) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  try {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const displayName =
      typeof req.user!.name === 'string' ? req.user!.name : '';
    const created = await createWorldForFirebaseUid(
      uid,
      email,
      displayName,
      parsed.data,
    );
    res.status(201).json({
      world: {
        id: String(created.id),
        ownerId: created.ownerUid,
        name: created.name,
        biome: created.biome,
        seed: created.seed,
        notes: created.notes,
        controls: created.controls,
        metrics: created.metrics,
        updatedAtMs:
          created.updatedAt instanceof Date
            ? created.updatedAt.getTime()
            : Date.now(),
      },
    });
  } catch (error: unknown) {
    console.error('Failed to create world:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to save world.';
    res.status(500).json({ error: message });
  }
});

app.put('/api/worlds/:id', requireAuth, async (req: AuthRequest, res) => {
  const worldId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(worldId) || worldId <= 0) {
    res.status(400).json({ error: 'Invalid world identifier.' });
    return;
  }

  const parsed = sanitizeIncomingWorldBody(req.body);
  if (!parsed.valid) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  try {
    const uid = req.user!.uid;
    const updated = await updateWorldForFirebaseUid(uid, worldId, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Saved world not found.' });
      return;
    }
    res.json({
      world: {
        id: String(updated.id),
        ownerId: updated.ownerUid,
        name: updated.name,
        biome: updated.biome,
        seed: updated.seed,
        notes: updated.notes,
        controls: updated.controls,
        metrics: updated.metrics,
        updatedAtMs:
          updated.updatedAt instanceof Date
            ? updated.updatedAt.getTime()
            : Date.now(),
      },
    });
  } catch (error: unknown) {
    console.error('Failed to update world:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to update world.';
    res.status(500).json({ error: message });
  }
});

app.delete('/api/worlds/:id', requireAuth, async (req: AuthRequest, res) => {
  const worldId = Number.parseInt(req.params.id, 10);
  if (!Number.isInteger(worldId) || worldId <= 0) {
    res.status(400).json({ error: 'Invalid world identifier.' });
    return;
  }

  try {
    const uid = req.user!.uid;
    const deleted = await deleteWorldForFirebaseUid(uid, worldId);
    if (!deleted) {
      res.status(404).json({ error: 'Saved world not found.' });
      return;
    }
    res.json({ ok: true });
  } catch (error: unknown) {
    console.error('Failed to delete world:', error);
    const message =
      error instanceof Error ? error.message : 'Failed to delete world.';
    res.status(500).json({ error: message });
  }
});

async function startServer() {
  const port = Number(process.env['PORT']) || 3000;

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
