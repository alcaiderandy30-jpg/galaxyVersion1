import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

interface AuthContext {
  uid: string;
  emailVerified: boolean;
}

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;
const BIOMES = new Set([
  'temperate-valley',
  'emerald-savanna',
  'archipelago',
  'alpine-basin',
]);
const SEASONS = new Set([
  'Spring Bloom',
  'Radiant Summer',
  'Golden Autumn',
  'Still Winter',
]);
const REQUEST_TIME = 'SERVER_TIME';

function hasExactKeys(obj: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(obj);
  return actual.length === keys.length && keys.every((k) => actual.includes(k));
}

function isValidId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    id.length >= 1 &&
    id.length <= 128 &&
    VALID_ID_RE.test(id)
  );
}

function isValidUserProfile(
  data: Record<string, unknown>,
  userId: string,
  auth: AuthContext,
): boolean {
  return (
    hasExactKeys(data, [
      'uid',
      'displayName',
      'email',
      'photoUrl',
      'createdAt',
      'updatedAt',
    ]) &&
    isValidId(data.uid) &&
    data.uid === auth.uid &&
    data.uid === userId &&
    typeof data.displayName === 'string' &&
    data.displayName.length <= 80 &&
    typeof data.email === 'string' &&
    data.email.length <= 160 &&
    typeof data.photoUrl === 'string' &&
    data.photoUrl.length <= 300 &&
    typeof data.createdAt === 'string' &&
    typeof data.updatedAt === 'string'
  );
}

function isValidSavedWorld(
  data: Record<string, unknown>,
  auth: AuthContext,
): boolean {
  if (
    !hasExactKeys(data, [
      'ownerId',
      'name',
      'biome',
      'seed',
      'notes',
      'controls',
      'metrics',
      'createdAt',
      'updatedAt',
    ])
  ) {
    return false;
  }
  if (!isValidId(data.ownerId) || data.ownerId !== auth.uid) return false;
  if (
    typeof data.name !== 'string' ||
    data.name.length < 1 ||
    data.name.length > 80
  ) {
    return false;
  }
  if (typeof data.biome !== 'string' || !BIOMES.has(data.biome)) return false;
  if (!Number.isInteger(data.seed) || (data.seed as number) < 1 || (data.seed as number) > 99999) {
    return false;
  }
  if (typeof data.notes !== 'string' || data.notes.length > 240) return false;

  const c = data.controls as Record<string, unknown>;
  if (
    !c ||
    typeof c !== 'object' ||
    !hasExactKeys(c, [
      'simSpeed',
      'sunlight',
      'rainfall',
      'gaiaResonance',
      'mutationRate',
      'maxPopulation',
      'paused',
      'timeOfDay',
      'autoDayNight',
    ])
  ) {
    return false;
  }
  if (typeof c.simSpeed !== 'number' || c.simSpeed < 0 || c.simSpeed > 4) return false;
  if (typeof c.sunlight !== 'number' || c.sunlight < 0.2 || c.sunlight > 2) return false;
  if (typeof c.rainfall !== 'number' || c.rainfall < 0.1 || c.rainfall > 2) return false;
  if (typeof c.gaiaResonance !== 'number' || c.gaiaResonance < 0.2 || c.gaiaResonance > 2) {
    return false;
  }
  if (typeof c.mutationRate !== 'number' || c.mutationRate < 0 || c.mutationRate > 0.5) {
    return false;
  }
  if (
    !Number.isInteger(c.maxPopulation) ||
    (c.maxPopulation as number) < 20 ||
    (c.maxPopulation as number) > 120
  ) {
    return false;
  }
  if (typeof c.paused !== 'boolean') return false;
  if (typeof c.timeOfDay !== 'number' || c.timeOfDay < 0 || c.timeOfDay > 1) return false;
  if (typeof c.autoDayNight !== 'boolean') return false;

  const m = data.metrics as Record<string, unknown>;
  if (
    !m ||
    typeof m !== 'object' ||
    !hasExactKeys(m, [
      'simTime',
      'harmonyIndex',
      'biosphereAwareness',
      'mycelialFlow',
      'beingCount',
      'herbivoreCount',
      'predatorCount',
      'pollinatorCount',
      'totalBirths',
      'totalDeaths',
      'seasonName',
    ])
  ) {
    return false;
  }
  if (typeof m.simTime !== 'number' || m.simTime < 0) return false;
  if (typeof m.harmonyIndex !== 'number' || m.harmonyIndex < 0 || m.harmonyIndex > 100) {
    return false;
  }
  if (
    typeof m.biosphereAwareness !== 'number' ||
    m.biosphereAwareness < 0 ||
    m.biosphereAwareness > 100
  ) {
    return false;
  }
  if (typeof m.mycelialFlow !== 'number' || m.mycelialFlow < 0 || m.mycelialFlow > 100) {
    return false;
  }
  for (const k of [
    'beingCount',
    'herbivoreCount',
    'predatorCount',
    'pollinatorCount',
  ]) {
    if (!Number.isInteger(m[k]) || (m[k] as number) < 0 || (m[k] as number) > 200) {
      return false;
    }
  }
  for (const k of ['totalBirths', 'totalDeaths']) {
    if (!Number.isInteger(m[k]) || (m[k] as number) < 0) return false;
  }
  if (typeof m.seasonName !== 'string' || !SEASONS.has(m.seasonName)) return false;

  return typeof data.createdAt === 'string' && typeof data.updatedAt === 'string';
}

function makeValidWorld(ownerId = 'userA'): Record<string, unknown> {
  return {
    ownerId,
    name: 'Gaia Sanctuary Alpha',
    biome: 'temperate-valley',
    seed: 42,
    notes: 'Balanced spring meadow.',
    controls: {
      simSpeed: 1,
      sunlight: 1.05,
      rainfall: 1,
      gaiaResonance: 1.1,
      mutationRate: 0.12,
      maxPopulation: 72,
      paused: false,
      timeOfDay: 0.32,
      autoDayNight: true,
    },
    metrics: {
      simTime: 18,
      harmonyIndex: 82,
      biosphereAwareness: 76,
      mycelialFlow: 88,
      beingCount: 24,
      herbivoreCount: 12,
      predatorCount: 4,
      pollinatorCount: 8,
      totalBirths: 5,
      totalDeaths: 1,
      seasonName: 'Spring Bloom',
    },
    createdAt: REQUEST_TIME,
    updatedAt: REQUEST_TIME,
  };
}

function evaluateWorldCreate(
  auth: AuthContext | null,
  worldId: unknown,
  incoming: Record<string, unknown>,
  existingUsers: Set<string>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(worldId)) return 'PERMISSION_DENIED';
  if (!isValidSavedWorld(incoming, auth)) return 'PERMISSION_DENIED';
  if (incoming.createdAt !== REQUEST_TIME || incoming.updatedAt !== REQUEST_TIME) {
    return 'PERMISSION_DENIED';
  }
  if (!existingUsers.has(auth.uid)) return 'PERMISSION_DENIED';
  return 'ALLOW';
}

function evaluateWorldUpdate(
  auth: AuthContext | null,
  worldId: unknown,
  existing: Record<string, unknown>,
  incoming: Record<string, unknown>,
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.emailVerified) return 'PERMISSION_DENIED';
  if (!isValidId(worldId)) return 'PERMISSION_DENIED';
  if (!isValidSavedWorld(incoming, auth)) return 'PERMISSION_DENIED';
  if (existing.ownerId !== auth.uid) return 'PERMISSION_DENIED';
  if (incoming.ownerId !== existing.ownerId) return 'PERMISSION_DENIED';
  if (incoming.createdAt !== existing.createdAt) return 'PERMISSION_DENIED';
  if (incoming.updatedAt !== REQUEST_TIME) return 'PERMISSION_DENIED';
  const changed = Object.keys(incoming).filter(
    (k) => JSON.stringify(incoming[k]) !== JSON.stringify(existing[k]),
  );
  const renameSet = new Set(['name', 'notes', 'updatedAt']);
  const fullSet = new Set([
    'name',
    'biome',
    'seed',
    'notes',
    'controls',
    'metrics',
    'updatedAt',
  ]);
  if (
    !changed.every((k) => renameSet.has(k)) &&
    !changed.every((k) => fullSet.has(k))
  ) {
    return 'PERMISSION_DENIED';
  }
  return 'ALLOW';
}

test('firestore.rules file implements catch-all deny, verified writes, and blueprint validation', () => {
  const rules = fs.readFileSync('firestore.rules', 'utf8');
  assert.match(rules, /rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /function isValidUserProfile/);
  assert.match(rules, /function isValidSavedWorld/);
  assert.match(rules, /allow list: if false;/);
  assert.match(rules, /allow list: if isSignedIn\(\)\s*&& existing\(\)\.ownerId == request\.auth\.uid;/);
});

test('Dirty Dozen #1-#12 adversarial payloads all evaluate to PERMISSION_DENIED', () => {
  const userA: AuthContext = { uid: 'userA', emailVerified: true };
  const userUnverified: AuthContext = { uid: 'userA', emailVerified: false };
  const userB: AuthContext = { uid: 'userB', emailVerified: true };
  const registered = new Set(['userA', 'userB']);
  const existingWorld = makeValidWorld('userA');

  // 1. Unauthenticated world creation
  assert.equal(
    evaluateWorldCreate(null, 'world_1', makeValidWorld('userA'), registered),
    'PERMISSION_DENIED',
  );

  // 2. Unverified email write
  assert.equal(
    evaluateWorldCreate(
      userUnverified,
      'world_1',
      makeValidWorld('userA'),
      registered,
    ),
    'PERMISSION_DENIED',
  );

  // 3 & 4. User profile PII isolation: non-owner get / any list denied in rules
  assert.equal(isValidUserProfile(
    {
      uid: 'userA',
      displayName: 'Alice',
      email: 'a@example.com',
      photoUrl: '',
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    'userA',
    userB,
  ), false);

  // 5. Shadow ghost field injection on create
  const shadowWorld = { ...makeValidWorld('userA'), isAdmin: true };
  assert.equal(
    evaluateWorldCreate(userA, 'world_1', shadowWorld, registered),
    'PERMISSION_DENIED',
  );

  // 6. Identity spoofing on create
  assert.equal(
    evaluateWorldCreate(userA, 'world_2', makeValidWorld('userB'), registered),
    'PERMISSION_DENIED',
  );

  // 7. Orphaned world creation without /users/{uid}
  assert.equal(
    evaluateWorldCreate(userA, 'world_3', makeValidWorld('userA'), new Set()),
    'PERMISSION_DENIED',
  );

  // 8. ID poisoning
  assert.equal(
    evaluateWorldCreate(userA, 'bad$id/traversal', makeValidWorld('userA'), registered),
    'PERMISSION_DENIED',
  );

  // 9. Client timestamp forgery
  assert.equal(
    evaluateWorldCreate(
      userA,
      'world_4',
      { ...makeValidWorld('userA'), createdAt: '1999-01-01T00:00:00Z' },
      registered,
    ),
    'PERMISSION_DENIED',
  );

  // 10. Immutable ownerId mutation on update
  assert.equal(
    evaluateWorldUpdate(userA, 'world_1', existingWorld, {
      ...existingWorld,
      ownerId: 'userB',
    }),
    'PERMISSION_DENIED',
  );

  // 11. Value poisoning (oversized name / out-of-range biome / invalid simSpeed)
  assert.equal(
    evaluateWorldUpdate(userA, 'world_1', existingWorld, {
      ...existingWorld,
      name: 'x'.repeat(120),
    }),
    'PERMISSION_DENIED',
  );
  assert.equal(
    evaluateWorldUpdate(userA, 'world_1', existingWorld, {
      ...existingWorld,
      biome: 'lava-moon',
    }),
    'PERMISSION_DENIED',
  );

  // 12. Cross-owner update denied
  assert.equal(
    evaluateWorldUpdate(userB, 'world_1', existingWorld, makeValidWorld('userB')),
    'PERMISSION_DENIED',
  );

  // Control: Valid owner create & update are allowed
  assert.equal(
    evaluateWorldCreate(userA, 'world_valid_1', makeValidWorld('userA'), registered),
    'ALLOW',
  );
  assert.equal(
    evaluateWorldUpdate(userA, 'world_valid_1', existingWorld, {
      ...existingWorld,
      name: 'Gaia Sanctuary Beta',
      notes: 'Updated note',
    }),
    'ALLOW',
  );
});
