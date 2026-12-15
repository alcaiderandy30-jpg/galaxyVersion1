import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIOME_PRESETS,
  HABITABLE_RADIUS,
  boostBeing,
  createLifeWorld,
  removeBeing,
  spawnBeingsInWorld,
  stepLifeWorld,
  terrainHeightAt,
  triggerBloomRain,
} from './lifeEngine';

test('createLifeWorld initializes terrain, flora, and all three species', () => {
  const world = createLifeWorld({ biome: 'temperate-valley', seed: 101 });
  assert.ok(world.flora.length >= 40);
  const herbivores = world.beings.filter((b) => b.species === 'herbivore');
  const predators = world.beings.filter((b) => b.species === 'predator');
  const pollinators = world.beings.filter((b) => b.species === 'pollinator');
  assert.equal(herbivores.length, 16);
  assert.equal(predators.length, 5);
  assert.equal(pollinators.length, 10);
});

test('stepLifeWorld advances simulation cleanly without NaN coordinates or out-of-bounds drift', () => {
  const world = createLifeWorld({ seed: 77, simSpeed: 1 });
  for (let i = 0; i < 60; i++) {
    stepLifeWorld(world, 0.05);
  }
  assert.ok(world.simTime > 2.5);
  assert.ok(world.history.length >= 2);
  for (const b of world.beings) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.z));
    assert.ok(Math.hypot(b.x, b.z) <= HABITABLE_RADIUS + 0.01);
  }
});

test('spawnBeingsInWorld respects maxPopulation cap and records event', () => {
  const world = createLifeWorld({ maxPopulation: 35 });
  const initialCount = world.beings.length; // 31
  spawnBeingsInWorld(world, 'herbivore', 10);
  assert.equal(world.beings.length, 35);
  assert.ok(world.beings.length > initialCount);
  assert.equal(world.events[0].kind, 'spawn');
});

test('triggerBloomRain boosts flora nutrition and being hydration', () => {
  const world = createLifeWorld();
  world.flora[0].nutrition = 20;
  world.beings[0].hydration = 30;
  triggerBloomRain(world);
  assert.equal(world.flora[0].nutrition, 60);
  assert.equal(world.beings[0].hydration, 58);
});

test('boostBeing and removeBeing modify individual living beings accurately', () => {
  const world = createLifeWorld();
  const target = world.beings[0];
  target.energy = 15;
  target.health = 40;
  assert.equal(boostBeing(world, target.id), true);
  assert.equal(target.energy, 100);
  assert.equal(target.health, 100);

  const countBefore = world.beings.length;
  assert.equal(removeBeing(world, target.id), true);
  assert.equal(world.beings.length, countBefore - 1);
  assert.equal(removeBeing(world, 'nonexistent'), false);
});

test('terrainHeightAt is deterministic for a given seed and biome', () => {
  const h1 = terrainHeightAt(12.5, -8.3, 42, 'archipelago');
  const h2 = terrainHeightAt(12.5, -8.3, 42, 'archipelago');
  assert.equal(h1, h2);
  assert.ok(BIOME_PRESETS['archipelago'].waterLevel > BIOME_PRESETS['temperate-valley'].waterLevel);
});
