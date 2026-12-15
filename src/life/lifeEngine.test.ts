import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIOME_PRESETS,
  HABITABLE_RADIUS,
  VOLCANO_CENTER_X,
  VOLCANO_CENTER_Z,
  boostBeing,
  channelPowerOfLife,
  createLifeWorld,
  getSeasonName,
  removeBeing,
  spawnBeingsInWorld,
  stepLifeWorld,
  terrainHeightAt,
  triggerBloomRain,
  triggerGaiaPulse,
  triggerVolcanoEruption,
} from './lifeEngine';

test('createLifeWorld initializes terrain, flora, Gaia sanctuary, volcano, and all three species across both islands', () => {
  const world = createLifeWorld({ biome: 'temperate-valley', seed: 101 });
  assert.ok(world.flora.length >= 80);
  const herbivores = world.beings.filter((b) => b.species === 'herbivore');
  const predators = world.beings.filter((b) => b.species === 'predator');
  const pollinators = world.beings.filter((b) => b.species === 'pollinator');
  assert.equal(herbivores.length, 22);
  assert.equal(predators.length, 7);
  assert.equal(pollinators.length, 15);
  assert.ok(
    world.gaia.sanctuaryY >= BIOME_PRESETS['temperate-valley'].waterLevel,
    'Heart of Gaia sanctuary spawns on dry ground above water',
  );
  assert.ok(
    world.beings.some((b) => Math.hypot(b.x - VOLCANO_CENTER_X, b.z - VOLCANO_CENTER_Z) < 30),
    'Living beings inhabit the neighboring Volcanic Island foothills',
  );
  assert.ok(world.gaia.earthBiosphereScaleKm2 === 510100000);
  assert.ok(world.gaia.harmonyIndex >= 5 && world.gaia.harmonyIndex <= 100);
  assert.ok(world.gaia.powerOfLife >= 50 && world.gaia.powerOfLife <= 100);
});

test('stepLifeWorld advances simulation cleanly without NaN coordinates or out-of-bounds drift', () => {
  const world = createLifeWorld({ seed: 77, simSpeed: 1 });
  for (let i = 0; i < 60; i++) {
    stepLifeWorld(world, 0.05);
  }
  assert.ok(world.simTime > 2.5);
  assert.ok(world.history.length >= 2);
  assert.ok(Number.isFinite(world.gaia.harmonyIndex));
  assert.ok(Number.isFinite(world.gaia.biosphereAwareness));
  assert.ok(Number.isFinite(world.gaia.powerOfLife));
  for (const b of world.beings) {
    assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y) && Number.isFinite(b.z));
    assert.ok(Math.hypot(b.x, b.z) <= HABITABLE_RADIUS + 0.01);
    assert.ok(b.awareness >= 0 && b.awareness <= 100);
  }
});

test('triggerGaiaPulse awakens living beings and initiates an expanding Earth heartbeat wave', () => {
  const world = createLifeWorld({ seed: 42 });
  const beforeAwareness = world.beings[0].awareness;
  triggerGaiaPulse(world);
  assert.equal(world.gaia.pulseEnergy, 1.0);
  assert.ok(world.beings[0].awareness > beforeAwareness);
  assert.equal(world.events[0].kind, 'gaia');
});

test('channelPowerOfLife spends real energy to heal creatures, boost flora, and emit life conduits', () => {
  const world = createLifeWorld({ seed: 42 });
  world.gaia.powerOfLife = 60;
  world.beings[0].health = 45;
  world.beings[0].energy = 40;
  world.flora[0].nutrition = 30;

  const res = channelPowerOfLife(world, 'manual');
  assert.equal(res.activated, true);
  assert.equal(res.spent, 18);
  assert.equal(world.gaia.powerOfLife, 42);
  assert.ok(world.beings[0].health > 45);
  assert.ok(world.beings[0].energy > 40);
  assert.ok(world.flora[0].nutrition > 30);
  assert.ok(world.gaia.links.some((l) => l.kind === 'life'));

  world.gaia.powerOfLife = 10;
  const blocked = channelPowerOfLife(world, 'manual');
  assert.equal(blocked.activated, false);
  assert.equal(blocked.spent, 0);
});

test('autonomous island management restores endangered species when enabled and stays inactive when disabled', () => {
  const managedWorld = createLifeWorld({ seed: 12, autoManage: true });
  managedWorld.beings = managedWorld.beings.filter((b) => b.species !== 'predator');
  managedWorld.gaia.powerOfLife = 75;
  managedWorld.gaia.stewardCooldown = 0;

  stepLifeWorld(managedWorld, 0.08);
  const restoredPredators = managedWorld.beings.filter(
    (b) => b.species === 'predator',
  );
  assert.ok(restoredPredators.length >= 1, 'Auto-manage restores missing predator');
  assert.ok(managedWorld.gaia.powerOfLife < 75, 'Auto-manage spends Power of Life');
  assert.equal(managedWorld.events[0].kind, 'steward');

  const manualWorld = createLifeWorld({ seed: 12, autoManage: false });
  manualWorld.beings = manualWorld.beings.filter((b) => b.species !== 'predator');
  manualWorld.gaia.stewardCooldown = 0;
  stepLifeWorld(manualWorld, 0.08);
  assert.equal(
    manualWorld.beings.filter((b) => b.species === 'predator').length,
    0,
    'Disabled autoManage does not spawn species',
  );
});

test('getSeasonName maps seasonPhase smoothly across all four Earth seasons', () => {
  assert.equal(getSeasonName(0.1), 'Spring Bloom');
  assert.equal(getSeasonName(0.35), 'Radiant Summer');
  assert.equal(getSeasonName(0.6), 'Golden Autumn');
  assert.equal(getSeasonName(0.85), 'Still Winter');
});

test('spawnBeingsInWorld respects maxPopulation cap and records event', () => {
  const world = createLifeWorld({ maxPopulation: 48 });
  const initialCount = world.beings.length; // 44
  spawnBeingsInWorld(world, 'herbivore', 10);
  assert.equal(world.beings.length, 48);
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

test('Mount Ignis Volcanic Island has elevated caldera rim, crater basin, dry land bridge, and triggerVolcanoEruption', () => {
  const calderaH = terrainHeightAt(VOLCANO_CENTER_X, VOLCANO_CENTER_Z, 42, 'temperate-valley');
  const rimH = terrainHeightAt(VOLCANO_CENTER_X + 3.0, VOLCANO_CENTER_Z, 42, 'temperate-valley');
  const bridgeH = terrainHeightAt(42, -8.5, 42, 'temperate-valley');
  assert.ok(rimH > calderaH + 2.5, 'Volcano rim stands clearly above depressed caldera center');
  assert.ok(bridgeH > 0, 'Natural basalt land bridge connects Gaia Island and Mount Ignis above sea level');

  const world = createLifeWorld({ seed: 42 });
  const beforeCount = world.gaia.eruptionCount;
  triggerVolcanoEruption(world);
  assert.equal(world.gaia.eruptionCount, beforeCount + 1);
  assert.equal(world.gaia.eruptionEnergy, 1.0);
  assert.equal(world.events[0].kind, 'volcano');
});
