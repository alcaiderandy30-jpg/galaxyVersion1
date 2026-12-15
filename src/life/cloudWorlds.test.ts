import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WORLD_SNAPSHOT_LIMITS,
  buildWorldPayloadFields,
  extractRestoredControls,
  sanitizeIncomingWorldBody,
  validateWorldSaveInput,
} from './worldSnapshots';
import { createLifeWorld } from './lifeEngine';

test('validateWorldSaveInput rejects empty titles and clamps oversized fields', () => {
  const empty = validateWorldSaveInput('   ', 'notes');
  assert.equal(empty.valid, false);
  assert.ok(empty.error);

  const oversized = validateWorldSaveInput('A'.repeat(120), 'N'.repeat(400));
  assert.equal(oversized.valid, true);
  assert.equal(
    oversized.sanitizedName.length,
    WORLD_SNAPSHOT_LIMITS.MAX_WORLD_NAME_LENGTH,
  );
  assert.equal(
    oversized.sanitizedNotes.length,
    WORLD_SNAPSHOT_LIMITS.MAX_NOTES_LENGTH,
  );
});

test('buildWorldPayloadFields enforces integer types and bounds matching schema', () => {
  const world = createLifeWorld({
    biome: 'archipelago',
    seed: 1234.6 as unknown as number,
    maxPopulation: 64.4 as unknown as number,
  });
  const payload = buildWorldPayloadFields(
    'user_123-abc',
    '  Emerald Archipelago  ',
    'Peaceful sea sanctuary',
    world,
  );

  assert.equal(payload.name, 'Emerald Archipelago');
  assert.equal(payload.biome, 'archipelago');
  assert.equal(Number.isInteger(payload.seed), true);
  assert.equal(Number.isInteger(payload.controls.maxPopulation), true);
  assert.equal(Number.isInteger(payload.metrics.beingCount), true);
  assert.equal(Number.isInteger(payload.metrics.totalBirths), true);
  assert.equal(Number.isInteger(payload.metrics.totalDeaths), true);
  assert.ok(WORLD_SNAPSHOT_LIMITS.SEASONS.includes(payload.metrics.seasonName));
});

test('sanitizeIncomingWorldBody validates and clamps API world payloads', () => {
  const invalid = sanitizeIncomingWorldBody({
    name: '',
    biome: 'temperate-valley',
  });
  assert.equal(invalid.valid, false);

  const badBiome = sanitizeIncomingWorldBody({
    name: 'Test',
    biome: 'lava-moon',
  });
  assert.equal(badBiome.valid, false);

  const ok = sanitizeIncomingWorldBody({
    name: '  Ocean Ring  ',
    biome: 'archipelago',
    seed: 999999,
    notes: 'High tide',
    controls: { simSpeed: 99, maxPopulation: 500 },
    metrics: { harmonyIndex: 150, seasonName: 'Radiant Summer' },
  });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.data.name, 'Ocean Ring');
    assert.equal(ok.data.seed, WORLD_SNAPSHOT_LIMITS.MAX_SEED);
    assert.equal(ok.data.controls.simSpeed, 4);
    assert.equal(ok.data.controls.maxPopulation, 120);
    assert.equal(ok.data.metrics.harmonyIndex, 100);
    assert.equal(ok.data.metrics.seasonName, 'Radiant Summer');
  }
});

test('extractRestoredControls round-trips saved world controls accurately', () => {
  const world = createLifeWorld({ biome: 'alpine-basin', seed: 777 });
  const payload = buildWorldPayloadFields('user1', 'Alpine Peak', '', world);
  const restored = extractRestoredControls({
    id: '1',
    ...payload,
    updatedAtMs: 0,
  });

  assert.equal(restored.biome, 'alpine-basin');
  assert.equal(restored.seed, 777);
  assert.equal(restored.maxPopulation, payload.controls.maxPopulation);
});
