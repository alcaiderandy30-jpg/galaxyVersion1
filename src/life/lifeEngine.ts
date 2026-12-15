import {
  BiomePreset,
  BiomePresetId,
  FloraPatch,
  LifeWorldState,
  LivingBeing,
  SpeciesId,
  WorldControls,
  WorldEvent,
} from './lifeTypes';

export const WORLD_RADIUS = 46;
export const HABITABLE_RADIUS = 42;

export const BIOME_PRESETS: Record<BiomePresetId, BiomePreset> = {
  'temperate-valley': {
    id: 'temperate-valley',
    name: 'Temperate Valley',
    description: 'Rolling emerald meadows surrounding a spring-fed central lake.',
    waterLevel: 0.0,
    terrainScale: 1.0,
    floraRichness: 1.0,
    skyDayHex: '#15253f',
    skyNightHex: '#050814',
    groundLowHex: '#b8a378',
    groundMidHex: '#2f6d46',
    groundHighHex: '#4f5d75',
    waterHex: '#1d7594',
    foliageHex: '#34a867',
  },
  'emerald-savanna': {
    id: 'emerald-savanna',
    name: 'Emerald Savanna',
    description: 'Warm sun-drenched plateaus with acacia groves and shallow oases.',
    waterLevel: -0.45,
    terrainScale: 0.85,
    floraRichness: 0.85,
    skyDayHex: '#22273c',
    skyNightHex: '#070913',
    groundLowHex: '#c9a66b',
    groundMidHex: '#637a3c',
    groundHighHex: '#84674c',
    waterHex: '#24829c',
    foliageHex: '#65a30d',
  },
  archipelago: {
    id: 'archipelago',
    name: 'Luminous Archipelago',
    description: 'High water channels weaving between fertile coastal islands.',
    waterLevel: 0.65,
    terrainScale: 1.15,
    floraRichness: 1.1,
    skyDayHex: '#132a42',
    skyNightHex: '#040914',
    groundLowHex: '#d4be8d',
    groundMidHex: '#25705b',
    groundHighHex: '#475569',
    waterHex: '#0e7490',
    foliageHex: '#10b981',
  },
  'alpine-basin': {
    id: 'alpine-basin',
    name: 'Crystal Alpine Basin',
    description: 'Highland ridges cradling a glacial basin and hardy pine forests.',
    waterLevel: -0.15,
    terrainScale: 1.35,
    floraRichness: 0.9,
    skyDayHex: '#18243a',
    skyNightHex: '#050711',
    groundLowHex: '#94a3b8',
    groundMidHex: '#2e5f57',
    groundHighHex: '#cbd5e1',
    waterHex: '#2563eb',
    foliageHex: '#059669',
  },
};

export const DEFAULT_WORLD_CONTROLS: WorldControls = {
  biome: 'temperate-valley',
  seed: 42,
  simSpeed: 1.0,
  sunlight: 1.05,
  rainfall: 1.0,
  mutationRate: 0.12,
  maxPopulation: 72,
  paused: false,
  timeOfDay: 0.32,
  autoDayNight: true,
};

const HERBIVORE_NAMES = [
  'Sylva',
  'Liora',
  'Fern',
  'Bramble',
  'Milo',
  'Clover',
  'Wren',
  'Sora',
  'Aspen',
  'Willow',
  'Reed',
  'Moss',
];

const PREDATOR_NAMES = [
  'Kael',
  'Vesper',
  'Onyx',
  'Talon',
  'Riven',
  'Nyx',
  'Ash',
  'Cinder',
  'Zephyr',
  'Flint',
];

const POLLINATOR_NAMES = [
  'Glimmer',
  'Lumen',
  'Petal',
  'Aether',
  'Spark',
  'Dew',
  'Iris',
  'Aura',
  'Halo',
  'Nectar',
];

export function createSeededRng(seed: number): () => number {
  let s = Math.floor(Math.abs(seed)) % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function terrainHeightAt(
  x: number,
  z: number,
  seed: number,
  biomeId: BiomePresetId,
): number {
  const biome = BIOME_PRESETS[biomeId];
  const r = Math.hypot(x, z);
  const s1 = (seed % 97) * 0.13;
  const s2 = ((seed * 7) % 89) * 0.17;

  // Multi-octave smooth organic island & central basin
  const ridge =
    Math.sin(x * 0.085 + s1) * Math.cos(z * 0.085 + s2) * 2.1 +
    Math.sin((x + z) * 0.055 - s2) * 1.4 +
    Math.cos((x - z) * 0.14 + s1) * 0.65;

  // Central lake depression + mid-ring fertile plateau + coastal taper
  const lakeDip = -2.4 * Math.exp(-(r * r) / 95);
  const islandDome = 1.65 * Math.exp(-Math.pow(Math.max(0, r - 14) / 22, 2));
  const coastalFalloff = Math.max(0, (r - (WORLD_RADIUS - 8)) * 0.45);

  return (ridge * 0.72 + lakeDip + islandDome) * biome.terrainScale - coastalFalloff;
}

export function isWaterAt(
  x: number,
  z: number,
  seed: number,
  biomeId: BiomePresetId,
): boolean {
  const biome = BIOME_PRESETS[biomeId];
  return terrainHeightAt(x, z, seed, biomeId) < biome.waterLevel;
}

function makeBeingName(species: SpeciesId, seq: number): string {
  const list =
    species === 'herbivore'
      ? HERBIVORE_NAMES
      : species === 'predator'
        ? PREDATOR_NAMES
        : POLLINATOR_NAMES;
  return `${list[seq % list.length]} #${seq}`;
}

function createBeing(
  seq: number,
  species: SpeciesId,
  x: number,
  z: number,
  controls: WorldControls,
  generation: number,
  rng: () => number,
  speedTrait?: number,
  sizeTrait?: number,
): LivingBeing {
  const groundY = Math.max(
    BIOME_PRESETS[controls.biome].waterLevel,
    terrainHeightAt(x, z, controls.seed, controls.biome),
  );
  const baseSpeed =
    species === 'herbivore' ? 3.2 : species === 'predator' ? 4.3 : 5.1;

  return {
    id: `being-${seq}`,
    name: makeBeingName(species, seq),
    species,
    x,
    z,
    y: species === 'pollinator' ? groundY + 4.5 + rng() * 2.5 : groundY,
    vx: 0,
    vz: 0,
    heading: rng() * Math.PI * 2,
    energy: 68 + rng() * 24,
    hydration: 70 + rng() * 25,
    health: 95 + rng() * 5,
    age: rng() * 8,
    maxAge:
      species === 'herbivore'
        ? 110 + rng() * 45
        : species === 'predator'
          ? 125 + rng() * 45
          : 85 + rng() * 35,
    generation,
    offspringCount: 0,
    speedTrait: speedTrait ?? baseSpeed * (0.9 + rng() * 0.2),
    sizeTrait: sizeTrait ?? 0.9 + rng() * 0.22,
    state: species === 'pollinator' ? 'Pollinating' : 'Foraging',
    reproduceCooldown: 10 + rng() * 8,
    wanderAngle: rng() * Math.PI * 2,
  };
}

function findDrySpawnPoint(
  controls: WorldControls,
  rng: () => number,
  minRadius = 7,
  maxRadius = HABITABLE_RADIUS - 4,
): [number, number] {
  const biome = BIOME_PRESETS[controls.biome];
  for (let attempt = 0; attempt < 30; attempt++) {
    const angle = rng() * Math.PI * 2;
    const rad = minRadius + rng() * (maxRadius - minRadius);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    if (terrainHeightAt(x, z, controls.seed, controls.biome) >= biome.waterLevel + 0.18) {
      return [x, z];
    }
  }
  return [14, 14];
}

function pushEvent(
  world: LifeWorldState,
  kind: WorldEvent['kind'],
  message: string,
) {
  world.events.unshift({
    id: `evt-${world.nextEntitySeq++}-${Math.floor(world.simTime * 10)}`,
    time: world.simTime,
    kind,
    message,
  });
  if (world.events.length > 24) {
    world.events.length = 24;
  }
}

export function clampWorldControls(controls: WorldControls): WorldControls {
  return {
    ...controls,
    seed: Math.max(1, Math.min(99999, Math.round(controls.seed))),
    simSpeed: Math.max(0, Math.min(4, controls.simSpeed)),
    sunlight: Math.max(0.2, Math.min(2, controls.sunlight)),
    rainfall: Math.max(0.1, Math.min(2, controls.rainfall)),
    mutationRate: Math.max(0, Math.min(0.5, controls.mutationRate)),
    maxPopulation: Math.max(20, Math.min(120, Math.round(controls.maxPopulation))),
    timeOfDay: ((controls.timeOfDay % 1) + 1) % 1,
  };
}

export function createLifeWorld(
  partialControls?: Partial<WorldControls>,
): LifeWorldState {
  const controls = clampWorldControls({
    ...DEFAULT_WORLD_CONTROLS,
    ...partialControls,
  });
  const biome = BIOME_PRESETS[controls.biome];
  const rng = createSeededRng(controls.seed);

  const flora: FloraPatch[] = [];
  const totalFlora = Math.round(76 * biome.floraRichness);
  for (let i = 0; i < totalFlora; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 5, HABITABLE_RADIUS - 2);
    const y = terrainHeightAt(x, z, controls.seed, controls.biome);
    const isTree = i % 3 === 0;
    flora.push({
      id: `flora-${i}`,
      x,
      z,
      y,
      nutrition: 65 + rng() * 35,
      maxNutrition: 100,
      kind: isTree ? 'tree' : 'shrub',
      scale: isTree ? 0.85 + rng() * 0.45 : 0.75 + rng() * 0.4,
    });
  }

  let seq = 1;
  const beings: LivingBeing[] = [];

  for (let i = 0; i < 16; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng);
    beings.push(createBeing(seq++, 'herbivore', x, z, controls, 1, rng));
  }
  for (let i = 0; i < 5; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 12);
    beings.push(createBeing(seq++, 'predator', x, z, controls, 1, rng));
  }
  for (let i = 0; i < 10; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 4);
    beings.push(createBeing(seq++, 'pollinator', x, z, controls, 1, rng));
  }

  const avgFlora =
    flora.length > 0
      ? flora.reduce((acc, f) => acc + f.nutrition, 0) / flora.length
      : 0;

  const world: LifeWorldState = {
    controls,
    simTime: 0,
    beings,
    flora,
    events: [
      {
        id: 'evt-init',
        time: 0,
        kind: 'biome',
        message: `Initialized ${biome.name} (Seed #${controls.seed}) with ${beings.length} living beings.`,
      },
    ],
    history: [
      {
        time: 0,
        herbivores: 16,
        predators: 5,
        pollinators: 10,
        avgFlora,
      },
    ],
    totalBirths: 0,
    totalDeaths: 0,
    lastSampleTime: 0,
    nextEntitySeq: seq,
  };

  return world;
}

export function spawnBeingsInWorld(
  world: LifeWorldState,
  species: SpeciesId,
  count: number,
): void {
  const rng = createSeededRng(
    world.controls.seed + Math.floor(world.simTime * 100) + world.nextEntitySeq,
  );
  const available = Math.max(0, world.controls.maxPopulation - world.beings.length);
  const toAdd = Math.min(count, available);
  for (let i = 0; i < toAdd; i++) {
    const [x, z] = findDrySpawnPoint(world.controls, rng);
    world.beings.push(
      createBeing(world.nextEntitySeq++, species, x, z, world.controls, 1, rng),
    );
  }
  if (toAdd > 0) {
    pushEvent(
      world,
      'spawn',
      `Introduced ${toAdd} ${species}${toAdd > 1 ? 's' : ''} into ${BIOME_PRESETS[world.controls.biome].name}.`,
    );
  }
}

export function triggerBloomRain(world: LifeWorldState): void {
  for (const patch of world.flora) {
    patch.nutrition = Math.min(patch.maxNutrition, patch.nutrition + 40);
  }
  for (const being of world.beings) {
    being.hydration = Math.min(100, being.hydration + 28);
  }
  pushEvent(
    world,
    'bloom',
    'Rainfall burst nourished all flora groves and hydrated living beings.',
  );
}

export function boostBeing(world: LifeWorldState, id: string): boolean {
  const b = world.beings.find((item) => item.id === id);
  if (!b) return false;
  b.energy = 100;
  b.hydration = 100;
  b.health = 100;
  return true;
}

export function removeBeing(world: LifeWorldState, id: string): boolean {
  const idx = world.beings.findIndex((item) => item.id === id);
  if (idx === -1) return false;
  world.beings.splice(idx, 1);
  return true;
}

export function stepLifeWorld(world: LifeWorldState, rawDt: number): void {
  const controls = world.controls;
  if (controls.paused || controls.simSpeed <= 0) return;

  const dt = Math.min(rawDt, 0.1) * controls.simSpeed;
  if (dt <= 0) return;

  world.simTime += dt;
  if (controls.autoDayNight) {
    controls.timeOfDay = (controls.timeOfDay + dt * 0.014) % 1;
  }

  const biome = BIOME_PRESETS[controls.biome];
  const rng = createSeededRng(
    controls.seed * 31 + Math.floor(world.simTime * 1000) + world.beings.length,
  );

  // 1. Regrow flora patches based on sunlight & rainfall
  const regrowthRate = 4.2 * controls.sunlight * controls.rainfall;
  for (let i = 0; i < world.flora.length; i++) {
    const patch = world.flora[i];
    if (patch.nutrition < patch.maxNutrition) {
      patch.nutrition = Math.min(
        patch.maxNutrition,
        patch.nutrition + regrowthRate * dt,
      );
    }
  }

  // 2. Step each living being
  const newOffspring: LivingBeing[] = [];
  const deadIds = new Set<string>();

  for (let i = 0; i < world.beings.length; i++) {
    const b = world.beings[i];
    b.age += dt;
    b.reproduceCooldown = Math.max(0, b.reproduceCooldown - dt);

    const energyDrain =
      b.species === 'predator' ? 1.55 : b.species === 'herbivore' ? 1.2 : 0.85;
    const hydrationDrain = Math.max(0.35, 1.15 - controls.rainfall * 0.35);

    b.energy = Math.max(0, b.energy - energyDrain * dt);
    b.hydration = Math.max(0, b.hydration - hydrationDrain * dt);

    if (b.energy <= 2 || b.hydration <= 2) {
      b.health = Math.max(0, b.health - 9.5 * dt);
    } else if (b.energy > 45 && b.hydration > 35 && b.health < 100) {
      b.health = Math.min(100, b.health + 3.2 * dt);
    }

    if (b.age >= b.maxAge || b.health <= 0) {
      deadIds.add(b.id);
      world.totalDeaths += 1;
      continue;
    }

    let targetX: number | null = null;
    let targetZ: number | null = null;
    let speedFactor = 1.0;

    if (b.species === 'herbivore') {
      // Check nearest predator
      let nearestPred: LivingBeing | null = null;
      let nearestPredDist = 11.5;
      for (let j = 0; j < world.beings.length; j++) {
        const other = world.beings[j];
        if (other.species !== 'predator' || deadIds.has(other.id)) continue;
        const d = Math.hypot(other.x - b.x, other.z - b.z);
        if (d < nearestPredDist) {
          nearestPredDist = d;
          nearestPred = other;
        }
      }

      if (nearestPred) {
        b.state = 'Fleeing';
        const dx = b.x - nearestPred.x;
        const dz = b.z - nearestPred.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        targetX = b.x + (dx / len) * 10;
        targetZ = b.z + (dz / len) * 10;
        speedFactor = 1.45;
      } else if (b.hydration < 42) {
        b.state = 'Seeking Water';
        // Central basin is toward origin, or coastal shoreline
        const r = Math.hypot(b.x, b.z);
        if (r > 12) {
          targetX = 0;
          targetZ = 0;
        } else {
          targetX = b.x * 1.1;
          targetZ = b.z * 1.1;
        }
        const localH = terrainHeightAt(b.x, b.z, controls.seed, controls.biome);
        if (localH <= biome.waterLevel + 0.55) {
          b.hydration = Math.min(100, b.hydration + 32 * dt);
          speedFactor = 0.2;
        }
      } else if (b.energy < 74) {
        b.state = 'Foraging';
        let bestPatch: FloraPatch | null = null;
        let bestScore = -Infinity;
        for (let f = 0; f < world.flora.length; f++) {
          const patch = world.flora[f];
          if (patch.nutrition < 18) continue;
          const d = Math.hypot(patch.x - b.x, patch.z - b.z);
          const score = patch.nutrition * 0.45 - d;
          if (score > bestScore) {
            bestScore = score;
            bestPatch = patch;
          }
        }
        if (bestPatch) {
          const d = Math.hypot(bestPatch.x - b.x, bestPatch.z - b.z);
          if (d < 1.8) {
            const bite = Math.min(bestPatch.nutrition, 26 * dt);
            bestPatch.nutrition -= bite;
            b.energy = Math.min(100, b.energy + bite * 1.5);
            speedFactor = 0.18;
          } else {
            targetX = bestPatch.x;
            targetZ = bestPatch.z;
            speedFactor = 1.05;
          }
        }
      } else {
        b.state = 'Resting';
        speedFactor = 0.45;
      }

      // Reproduce if thriving
      if (
        b.energy > 76 &&
        b.hydration > 55 &&
        b.reproduceCooldown <= 0 &&
        world.beings.length + newOffspring.length < controls.maxPopulation
      ) {
        b.state = 'Reproducing';
        b.energy -= 26;
        b.reproduceCooldown = 20;
        b.offspringCount += 1;
        const mut = controls.mutationRate;
        const child = createBeing(
          world.nextEntitySeq++,
          'herbivore',
          b.x + (rng() - 0.5) * 2,
          b.z + (rng() - 0.5) * 2,
          controls,
          b.generation + 1,
          rng,
          Math.max(2.2, Math.min(4.8, b.speedTrait * (1 + (rng() - 0.5) * mut))),
          Math.max(0.7, Math.min(1.4, b.sizeTrait * (1 + (rng() - 0.5) * mut))),
        );
        newOffspring.push(child);
        world.totalBirths += 1;
        pushEvent(
          world,
          'birth',
          `${child.name} (Gen ${child.generation}) born in ${biome.name}.`,
        );
      }
    } else if (b.species === 'predator') {
      if (b.hydration < 35) {
        b.state = 'Seeking Water';
        targetX = 0;
        targetZ = 0;
        const localH = terrainHeightAt(b.x, b.z, controls.seed, controls.biome);
        if (localH <= biome.waterLevel + 0.55) {
          b.hydration = Math.min(100, b.hydration + 30 * dt);
          speedFactor = 0.2;
        }
      } else if (b.energy < 80) {
        let prey: LivingBeing | null = null;
        let preyDist = 22;
        for (let j = 0; j < world.beings.length; j++) {
          const other = world.beings[j];
          if (other.species !== 'herbivore' || deadIds.has(other.id)) continue;
          const d = Math.hypot(other.x - b.x, other.z - b.z);
          if (d < preyDist) {
            preyDist = d;
            prey = other;
          }
        }
        if (prey) {
          b.state = 'Hunting';
          if (preyDist < 1.45) {
            deadIds.add(prey.id);
            world.totalDeaths += 1;
            b.energy = Math.min(100, b.energy + 48);
            pushEvent(world, 'hunt', `${b.name} hunted ${prey.name}.`);
            speedFactor = 0.3;
          } else {
            targetX = prey.x;
            targetZ = prey.z;
            speedFactor = 1.32;
          }
        } else {
          b.state = 'Foraging';
          speedFactor = 0.85;
        }
      } else {
        b.state = 'Resting';
        speedFactor = 0.4;
      }

      if (
        b.energy > 82 &&
        b.hydration > 50 &&
        b.reproduceCooldown <= 0 &&
        world.beings.length + newOffspring.length < controls.maxPopulation
      ) {
        b.state = 'Reproducing';
        b.energy -= 32;
        b.reproduceCooldown = 28;
        b.offspringCount += 1;
        const mut = controls.mutationRate;
        const child = createBeing(
          world.nextEntitySeq++,
          'predator',
          b.x + (rng() - 0.5) * 2.5,
          b.z + (rng() - 0.5) * 2.5,
          controls,
          b.generation + 1,
          rng,
          Math.max(3.2, Math.min(6.0, b.speedTrait * (1 + (rng() - 0.5) * mut))),
          Math.max(0.75, Math.min(1.45, b.sizeTrait * (1 + (rng() - 0.5) * mut))),
        );
        newOffspring.push(child);
        world.totalBirths += 1;
        pushEvent(
          world,
          'birth',
          `${child.name} (Gen ${child.generation}) joined the pack.`,
        );
      }
    } else {
      // Pollinators glide from flora to flora, boosting growth
      b.state = 'Pollinating';
      let targetFlora: FloraPatch | null = null;
      let bestDist = Infinity;
      for (let f = 0; f < world.flora.length; f += 2) {
        const patch = world.flora[f];
        const d = Math.hypot(patch.x - b.x, patch.z - b.z);
        if (d > 2.2 && d < bestDist) {
          bestDist = d;
          targetFlora = patch;
        }
      }
      if (targetFlora) {
        targetX = targetFlora.x;
        targetZ = targetFlora.z;
        if (bestDist < 4.5) {
          targetFlora.nutrition = Math.min(
            targetFlora.maxNutrition,
            targetFlora.nutrition + 10 * dt,
          );
          b.energy = Math.min(100, b.energy + 8 * dt);
        }
      }

      if (
        b.energy > 80 &&
        b.reproduceCooldown <= 0 &&
        world.beings.length + newOffspring.length < controls.maxPopulation
      ) {
        b.energy -= 22;
        b.reproduceCooldown = 26;
        b.offspringCount += 1;
        const child = createBeing(
          world.nextEntitySeq++,
          'pollinator',
          b.x + (rng() - 0.5) * 2,
          b.z + (rng() - 0.5) * 2,
          controls,
          b.generation + 1,
          rng,
        );
        newOffspring.push(child);
        world.totalBirths += 1;
      }
    }

    // Steering & locomotion
    if (targetX !== null && targetZ !== null) {
      const desiredAngle = Math.atan2(targetZ - b.z, targetX - b.x);
      let diff = desiredAngle - b.heading;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      b.heading += diff * Math.min(1, dt * 4.5);
    } else {
      b.wanderAngle += (rng() - 0.5) * 2.4 * dt;
      b.heading += Math.sin(b.wanderAngle) * 1.4 * dt;
    }

    const speed = b.speedTrait * speedFactor;
    b.vx = Math.cos(b.heading) * speed;
    b.vz = Math.sin(b.heading) * speed;
    b.x += b.vx * dt;
    b.z += b.vz * dt;

    // Soft circular island boundary reflection
    const r = Math.hypot(b.x, b.z);
    if (r > HABITABLE_RADIUS) {
      const nx = b.x / r;
      const nz = b.z / r;
      b.x = nx * HABITABLE_RADIUS;
      b.z = nz * HABITABLE_RADIUS;
      b.heading = Math.atan2(-nz, -nx) + (rng() - 0.5) * 0.6;
    }

    // Keep land creatures out of deep water unless actively seeking water
    const h = terrainHeightAt(b.x, b.z, controls.seed, controls.biome);
    if (b.species === 'pollinator') {
      b.y =
        Math.max(biome.waterLevel, h) +
        4.2 +
        Math.sin(world.simTime * 2.5 + i) * 0.9;
    } else {
      if (h < biome.waterLevel - 0.25 && b.state !== 'Seeking Water') {
        b.heading += Math.PI * 0.65;
      }
      b.y = Math.max(biome.waterLevel - 0.08, h);
    }
  }

  if (deadIds.size > 0) {
    world.beings = world.beings.filter((b) => !deadIds.has(b.id));
  }
  if (newOffspring.length > 0) {
    world.beings.push(...newOffspring);
  }

  // Record population sample every 1.2 sim seconds
  if (world.simTime - world.lastSampleTime >= 1.2) {
    world.lastSampleTime = world.simTime;
    let herbivores = 0;
    let predators = 0;
    let pollinators = 0;
    for (let i = 0; i < world.beings.length; i++) {
      const sp = world.beings[i].species;
      if (sp === 'herbivore') herbivores++;
      else if (sp === 'predator') predators++;
      else pollinators++;
    }
    const avgFlora =
      world.flora.length > 0
        ? world.flora.reduce((acc, f) => acc + f.nutrition, 0) / world.flora.length
        : 0;

    world.history.push({
      time: world.simTime,
      herbivores,
      predators,
      pollinators,
      avgFlora,
    });
    if (world.history.length > 60) {
      world.history.shift();
    }
  }
}
