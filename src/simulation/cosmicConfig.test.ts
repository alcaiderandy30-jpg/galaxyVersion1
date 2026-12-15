import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLUSTER_PRESETS,
  COLOR_PALETTES,
  DEFAULT_SIMULATION_PARAMS,
  SOLAR_PLANETS,
  STAR_CONDUITS,
  TOWER_NODES,
  clampSimulationParams,
  computeOrbitalPosition,
  dampScalar,
  validateTowerTopology,
} from './cosmicConfig';

test('Tower of Life topology connects all 10 nodes into a single graph', () => {
  const result = validateTowerTopology(TOWER_NODES);
  assert.equal(result.valid, true);
  assert.deepEqual(result.disconnectedNodes, []);
  assert.ok(result.edgeCount >= 14);
});

test('Star conduits reference valid Tower nodes and Cluster presets', () => {
  const nodeIds = new Set(TOWER_NODES.map((n) => n.id));
  const clusterIds = new Set(CLUSTER_PRESETS.map((c) => c.id));
  for (const conduit of STAR_CONDUITS) {
    assert.ok(nodeIds.has(conduit.fromNodeId), `Missing node ${conduit.fromNodeId}`);
    assert.ok(clusterIds.has(conduit.clusterId), `Missing cluster ${conduit.clusterId}`);
  }
});

test('Solar System contains all 8 ordered planets with increasing orbital radii', () => {
  assert.equal(SOLAR_PLANETS.length, 8);
  for (let i = 1; i < SOLAR_PLANETS.length; i++) {
    assert.ok(
      SOLAR_PLANETS[i].orbitRadius > SOLAR_PLANETS[i - 1].orbitRadius,
      `Planet ${SOLAR_PLANETS[i].name} orbitRadius should exceed previous`,
    );
  }
});

test('computeOrbitalPosition preserves orbital radius on flat inclination', () => {
  const [x, y, z] = computeOrbitalPosition(10, 1.0, Math.PI / 3, 0, 0);
  const r = Math.hypot(x, y, z);
  assert.ok(Math.abs(r - 10) < 1e-6);
  assert.equal(y, 0);
});

test('computeOrbitalPosition preserves radius when orbital inclination is non-zero', () => {
  const [x, y, z] = computeOrbitalPosition(12, 0.5, 1.7, 0.4, 0.15);
  const r = Math.hypot(x, y, z);
  assert.ok(Math.abs(r - 12) < 1e-6);
});

test('dampScalar converges monotonically toward target', () => {
  let value = 0;
  for (let i = 0; i < 30; i++) {
    const next = dampScalar(value, 10, 6, 0.016);
    assert.ok(next > value && next <= 10);
    value = next;
  }
  assert.ok(value > 9.0);
});

test('clampSimulationParams keeps bloom and speed parameters within safe bounds', () => {
  const clamped = clampSimulationParams({
    ...DEFAULT_SIMULATION_PARAMS,
    particleSpeed: 99,
    orbitSpeed: -5,
    bloomStrength: 10,
    bloomThreshold: -2,
    bloomRadius: 4,
  });
  assert.equal(clamped.particleSpeed, 3);
  assert.equal(clamped.orbitSpeed, 0);
  assert.equal(clamped.bloomStrength, 3);
  assert.equal(clamped.bloomThreshold, 0);
  assert.equal(clamped.bloomRadius, 1.5);
});

test('all color palettes provide valid hex swatches', () => {
  for (const palette of Object.values(COLOR_PALETTES)) {
    assert.equal(palette.swatches.length, 3);
    assert.match(palette.coreColor, /^#[0-9a-f]{6}$/i);
    assert.match(palette.midColor, /^#[0-9a-f]{6}$/i);
    assert.match(palette.outerColor, /^#[0-9a-f]{6}$/i);
  }
});
