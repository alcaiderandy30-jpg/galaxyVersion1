import {
  BiomePreset,
  BiomePresetId,
  ConsciousLink,
  FloraPatch,
  GaiaState,
  LifeWorldState,
  LivingBeing,
  SeasonName,
  SpeciesId,
  WorldControls,
  WorldEvent,
} from './lifeTypes';

export const WORLD_RADIUS = 130;
export const HABITABLE_RADIUS = 118;
export const VOLCANO_CENTER_X = 76;
export const VOLCANO_CENTER_Z = -16;
export const VOLCANO_CRATER_RADIUS = 4.2;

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
  gaiaResonance: 1.1,
  mutationRate: 0.12,
  maxPopulation: 96,
  paused: false,
  timeOfDay: 0.32,
  autoDayNight: true,
  autoManage: true,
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

export function getSeasonName(seasonPhase: number): SeasonName {
  const p = ((seasonPhase % 1) + 1) % 1;
  if (p < 0.25) return 'Spring Bloom';
  if (p < 0.5) return 'Radiant Summer';
  if (p < 0.75) return 'Golden Autumn';
  return 'Still Winter';
}

export function getSeasonGrowthMultiplier(seasonPhase: number): number {
  const p = ((seasonPhase % 1) + 1) % 1;
  return 0.75 + 0.45 * Math.sin(p * Math.PI * 2 + 0.4);
}

function distToSegment(
  px: number,
  pz: number,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): number {
  const vx = bx - ax;
  const vz = bz - az;
  const wx = px - ax;
  const wz = pz - az;
  const c1 = wx * vx + wz * vz;
  if (c1 <= 0) return Math.hypot(px - ax, pz - az);
  const c2 = vx * vx + vz * vz;
  if (c2 <= c1) return Math.hypot(px - bx, pz - bz);
  const b = c1 / c2;
  return Math.hypot(px - (ax + b * vx), pz - (az + b * vz));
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

  // Multi-octave smooth organic island bedrock
  const ridge =
    Math.sin(x * 0.085 + s1) * Math.cos(z * 0.085 + s2) * 2.1 +
    Math.sin((x + z) * 0.055 - s2) * 1.4 +
    Math.cos((x - z) * 0.14 + s1) * 0.65;

  // 1. Primary Gaia Island around (0, 0)
  const lakeDip = -2.4 * Math.exp(-(r * r) / 95);
  const islandDome = 1.65 * Math.exp(-Math.pow(Math.max(0, r - 14) / 22, 2));
  const coastalFalloff = Math.max(0, (r - 38) * 0.48);
  const gaiaH = (ridge * 0.72 + lakeDip + islandDome) * biome.terrainScale - coastalFalloff;

  // 2. Neighboring Live Volcanic Island ("Mount Ignis") around (76, -16)
  const dv = Math.hypot(x - VOLCANO_CENTER_X, z - VOLCANO_CENTER_Z);
  const volcPlateau =
    2.45 * Math.exp(-(dv * dv) / 720) + biome.waterLevel * 0.65;
  const volcCone =
    13.6 * Math.exp(-Math.pow(Math.max(0, dv - 2.7) / 7.4, 2));
  const craterDip = -4.2 * Math.exp(-(dv * dv) / 9.0);
  const volcNoise = ridge * 0.42 * Math.min(1, Math.max(0, (dv - 5.2) / 13));
  const volcFalloff = Math.max(0, (dv - 28.5) * 0.62);
  const volcH =
    (volcPlateau + volcCone + craterDip + volcNoise) *
      (0.88 + 0.12 * biome.terrainScale) -
    volcFalloff;

  // 3. Natural Basalt Land Bridge across the strait connecting both islands
  const dBridge = distToSegment(x, z, 33, -6, 51, -11);
  const bridgeNoise = Math.sin(x * 0.24 + s1) * 0.25;
  const bridgeH =
    dBridge < 7.0
      ? biome.waterLevel +
        1.15 +
        bridgeNoise -
        Math.max(0, (dBridge - 2.6) * 1.15)
      : -12;

  const earthCurvature = Math.max(0, r - 122) * 0.06;
  return Math.max(-5.2, Math.max(gaiaH, volcH, bridgeH)) - earthCurvature;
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

function findSanctuaryPosition(controls: WorldControls): [number, number, number] {
  const biome = BIOME_PRESETS[controls.biome];
  let bestX = 0;
  let bestZ = -18;
  let bestH = -Infinity;
  // Scan elevated ring for highest scenic dry ridge near northern meadow
  for (let angle = -Math.PI * 0.85; angle <= Math.PI * 1.15; angle += 0.28) {
    for (let rad = 14; rad <= 24; rad += 3) {
      const cx = Math.cos(angle) * rad;
      const cz = Math.sin(angle) * rad;
      const h = terrainHeightAt(cx, cz, controls.seed, controls.biome);
      if (h > bestH && h >= biome.waterLevel + 0.35) {
        bestH = h;
        bestX = cx;
        bestZ = cz;
      }
    }
  }
  const finalY = Math.max(biome.waterLevel + 0.3, bestH > -Infinity ? bestH : 0.8);
  return [bestX, finalY, bestZ];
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
  initialAwareness?: number,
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
    mood: species === 'pollinator' ? 'Curious' : 'Serene',
    awareness: initialAwareness ?? (24 + rng() * 28),
    bondPartnerId: null,
    memoryText:
      species === 'pollinator'
        ? 'Listening to canopy nectar winds'
        : species === 'predator'
          ? 'Scenting ridge trails under open sky'
          : 'Awakened on emerald meadow turf',
    reproduceCooldown: 10 + rng() * 8,
    wanderAngle: rng() * Math.PI * 2,
  };
}

function findDrySpawnPoint(
  controls: WorldControls,
  rng: () => number,
  minRadius = 7,
  maxRadius = 38,
  island: 'gaia' | 'volcano' = 'gaia',
): [number, number] {
  const biome = BIOME_PRESETS[controls.biome];
  for (let attempt = 0; attempt < 36; attempt++) {
    const angle = rng() * Math.PI * 2;
    const rad = minRadius + rng() * (maxRadius - minRadius);
    const cx = island === 'volcano' ? VOLCANO_CENTER_X : 0;
    const cz = island === 'volcano' ? VOLCANO_CENTER_Z : 0;
    const x = cx + Math.cos(angle) * rad;
    const z = cz + Math.sin(angle) * rad;
    if (
      island === 'volcano' &&
      Math.hypot(x - VOLCANO_CENTER_X, z - VOLCANO_CENTER_Z) < 11.2
    ) {
      continue;
    }
    if (terrainHeightAt(x, z, controls.seed, controls.biome) >= biome.waterLevel + 0.22) {
      return [x, z];
    }
  }
  return island === 'volcano'
    ? [VOLCANO_CENTER_X - 18, VOLCANO_CENTER_Z + 8]
    : [14, 14];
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

export function clampWorldControls(
  controls: Omit<WorldControls, 'autoManage'> & { autoManage?: boolean },
): WorldControls {
  return {
    ...controls,
    seed: Math.max(1, Math.min(99999, Math.round(controls.seed))),
    simSpeed: Math.max(0, Math.min(4, controls.simSpeed)),
    sunlight: Math.max(0.2, Math.min(2, controls.sunlight)),
    rainfall: Math.max(0.1, Math.min(2, controls.rainfall)),
    gaiaResonance: Math.max(0.2, Math.min(2, controls.gaiaResonance ?? 1.1)),
    mutationRate: Math.max(0, Math.min(0.5, controls.mutationRate)),
    maxPopulation: Math.max(20, Math.min(120, Math.round(controls.maxPopulation))),
    timeOfDay: ((controls.timeOfDay % 1) + 1) % 1,
    autoManage: controls.autoManage ?? true,
  };
}

function computeGaiaMetrics(
  beings: LivingBeing[],
  flora: FloraPatch[],
  controls: WorldControls,
  links: ConsciousLink[],
): { harmonyIndex: number; mycelialFlow: number; biosphereAwareness: number } {
  let herbivores = 0;
  let predators = 0;
  let pollinators = 0;
  let totalAwareness = 0;
  let calmCount = 0;

  for (let i = 0; i < beings.length; i++) {
    const b = beings[i];
    if (b.species === 'herbivore') herbivores++;
    else if (b.species === 'predator') predators++;
    else pollinators++;
    totalAwareness += b.awareness;
    if (b.state !== 'Fleeing' && b.health > 50) calmCount++;
  }

  const avgFlora =
    flora.length > 0
      ? flora.reduce((acc, f) => acc + f.nutrition, 0) / flora.length
      : 0;
  const avgAwareness = beings.length > 0 ? totalAwareness / beings.length : 0;

  const diversityScore =
    (herbivores > 0 ? 34 : 0) +
    (predators > 0 ? 33 : 0) +
    (pollinators > 0 ? 33 : 0);
  const calmRatio = beings.length > 0 ? (calmCount / beings.length) * 100 : 50;

  const harmonyIndex = Math.max(
    5,
    Math.min(
      100,
      diversityScore * 0.35 +
        avgFlora * 0.35 +
        calmRatio * 0.3,
    ),
  );

  const mycelialFlow = Math.max(
    8,
    Math.min(
      100,
      avgFlora * 0.52 +
        Math.min(28, pollinators * 2.2) +
        controls.rainfall * 10 * controls.gaiaResonance,
    ),
  );

  const linkBoost = Math.min(24, links.length * 1.4);
  const biosphereAwareness = Math.max(
    10,
    Math.min(100, avgAwareness * 0.72 + linkBoost + controls.gaiaResonance * 8),
  );

  return { harmonyIndex, mycelialFlow, biosphereAwareness };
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

  const [sx, sy, sz] = findSanctuaryPosition(controls);

  const flora: FloraPatch[] = [];
  const totalGaiaFlora = Math.round(72 * biome.floraRichness);
  for (let i = 0; i < totalGaiaFlora; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 5, 37, 'gaia');
    // Keep slight clearing immediately beneath Heart of Gaia
    if (Math.hypot(x - sx, z - sz) < 3.4) continue;
    const y = terrainHeightAt(x, z, controls.seed, controls.biome);
    const isTree = i % 3 === 0;
    flora.push({
      id: `flora-${i}`,
      x,
      z,
      y,
      nutrition: 68 + rng() * 32,
      maxNutrition: 100,
      kind: isTree ? 'tree' : 'shrub',
      scale: isTree ? 0.85 + rng() * 0.45 : 0.75 + rng() * 0.4,
    });
  }

  // Fertile volcanic-ash flora groves on the lower slopes of the neighboring Volcanic Island
  const totalVolcanoFlora = Math.round(42 * biome.floraRichness);
  for (let i = 0; i < totalVolcanoFlora; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 12.5, 26.5, 'volcano');
    const y = terrainHeightAt(x, z, controls.seed, controls.biome);
    const isTree = i % 3 === 0;
    flora.push({
      id: `flora-volc-${i}`,
      x,
      z,
      y,
      nutrition: 72 + rng() * 28,
      maxNutrition: 100,
      kind: isTree ? 'tree' : 'shrub',
      scale: isTree ? 0.82 + rng() * 0.42 : 0.72 + rng() * 0.38,
    });
  }

  let seq = 1;
  const beings: LivingBeing[] = [];

  // Primary Gaia Island population
  for (let i = 0; i < 15; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 7, 35, 'gaia');
    beings.push(createBeing(seq++, 'herbivore', x, z, controls, 1, rng));
  }
  for (let i = 0; i < 4; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 12, 35, 'gaia');
    beings.push(createBeing(seq++, 'predator', x, z, controls, 1, rng));
  }
  for (let i = 0; i < 10; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 4, 34, 'gaia');
    beings.push(createBeing(seq++, 'pollinator', x, z, controls, 1, rng));
  }

  // Neighboring Live Volcanic Island population ("Mount Ignis")
  for (let i = 0; i < 7; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 12.5, 26, 'volcano');
    const b = createBeing(seq++, 'herbivore', x, z, controls, 1, rng);
    b.memoryText = 'Grazing fertile volcanic mineral meadows';
    beings.push(b);
  }
  for (let i = 0; i < 3; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 13, 25, 'volcano');
    const b = createBeing(seq++, 'predator', x, z, controls, 1, rng);
    b.memoryText = 'Prowling warm obsidian ridge trails';
    beings.push(b);
  }
  for (let i = 0; i < 5; i++) {
    const [x, z] = findDrySpawnPoint(controls, rng, 12, 25, 'volcano');
    const b = createBeing(seq++, 'pollinator', x, z, controls, 1, rng);
    b.memoryText = 'Gathering radiant nectar along volcanic foothills';
    beings.push(b);
  }

  const initialLinks: ConsciousLink[] = [];
  for (let i = 0; i < Math.min(6, beings.length); i++) {
    const b = beings[i];
    if (Math.hypot(b.x - sx, b.z - sz) < 28) {
      initialLinks.push({
        fromX: b.x,
        fromY: b.y + 0.9,
        fromZ: b.z,
        toX: sx,
        toY: sy + 3.8,
        toZ: sz,
        kind: 'gaia',
        strength: 0.65,
      });
    }
  }

  const volcanoY = terrainHeightAt(
    VOLCANO_CENTER_X,
    VOLCANO_CENTER_Z,
    controls.seed,
    controls.biome,
  );
  const metrics = computeGaiaMetrics(beings, flora, controls, initialLinks);
  const gaia: GaiaState = {
    sanctuaryX: sx,
    sanctuaryY: sy,
    sanctuaryZ: sz,
    volcanoX: VOLCANO_CENTER_X,
    volcanoY,
    volcanoZ: VOLCANO_CENTER_Z,
    volcanoActivity: 58,
    eruptionEnergy: 0.45,
    eruptionCount: 0,
    nextAutoEruptionTime: 24,
    earthBiosphereScaleKm2: 510100000,
    harmonyIndex: metrics.harmonyIndex,
    mycelialFlow: metrics.mycelialFlow,
    biosphereAwareness: metrics.biosphereAwareness,
    powerOfLife: 74,
    powerFlux: 2.6,
    lastStewardAction: 'Monitoring twin-island harmony',
    lastStewardTime: -10,
    stewardCooldown: 3.0,
    pulseEnergy: 0.75,
    pulseRadius: 6,
    nextAutoPulseTime: 22,
    seasonPhase: 0.12,
    links: initialLinks,
  };

  const avgFlora =
    flora.length > 0
      ? flora.reduce((acc, f) => acc + f.nutrition, 0) / flora.length
      : 0;

  const world: LifeWorldState = {
    controls,
    simTime: 0,
    beings,
    flora,
    gaia,
    events: [
      {
        id: 'evt-init',
        time: 0,
        kind: 'biome',
        message: `Awakened Earth-scale ${biome.name} & Mount Ignis Volcanic Island with ${beings.length} living beings.`,
      },
    ],
    history: [
      {
        time: 0,
        herbivores: 22,
        predators: 7,
        pollinators: 15,
        avgFlora,
        harmony: metrics.harmonyIndex,
        awareness: metrics.biosphereAwareness,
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
    const island = i % 3 === 2 ? 'volcano' : 'gaia';
    const [x, z] = findDrySpawnPoint(
      world.controls,
      rng,
      island === 'volcano' ? 12.5 : 7,
      island === 'volcano' ? 26 : 36,
      island,
    );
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
    being.memoryText = 'Refreshed beneath living rain clouds';
  }
  world.gaia.mycelialFlow = Math.min(100, world.gaia.mycelialFlow + 14);
  pushEvent(
    world,
    'bloom',
    'Living rain nourished soil mycelia, groves, and creatures.',
  );
}

export function triggerGaiaPulse(world: LifeWorldState): void {
  world.gaia.pulseEnergy = 1.0;
  world.gaia.pulseRadius = 0.5;
  world.gaia.nextAutoPulseTime = world.simTime + 24;

  for (const patch of world.flora) {
    patch.nutrition = Math.min(patch.maxNutrition, patch.nutrition + 18);
  }
  for (const being of world.beings) {
    being.awareness = Math.min(100, being.awareness + 16);
    being.health = Math.min(100, being.health + 12);
    being.hydration = Math.min(100, being.hydration + 8);
    if (being.state !== 'Fleeing' && being.state !== 'Hunting') {
      being.mood = 'Awakened';
      being.memoryText = 'Felt Earth’s harmonic pulse through the soil';
    }
  }

  world.gaia.biosphereAwareness = Math.min(100, world.gaia.biosphereAwareness + 12);
  world.gaia.mycelialFlow = Math.min(100, world.gaia.mycelialFlow + 18);
  pushEvent(
    world,
    'gaia',
    'Heart of Gaia emitted a planetary resonance pulse across the biosphere.',
  );
}

export function triggerVolcanoEruption(world: LifeWorldState): void {
  const gaia = world.gaia;
  gaia.eruptionEnergy = 1.0;
  gaia.eruptionCount += 1;
  gaia.volcanoActivity = 36;
  gaia.nextAutoEruptionTime = world.simTime + 28;
  gaia.powerOfLife = Math.min(100, gaia.powerOfLife + 12);

  // Mineral-rich volcanic ash nourishes flora across the Volcanic Island & biosphere
  for (const patch of world.flora) {
    const dv = Math.hypot(patch.x - gaia.volcanoX, patch.z - gaia.volcanoZ);
    patch.nutrition = Math.min(
      patch.maxNutrition,
      patch.nutrition + (dv < 38 ? 22 : 8),
    );
  }

  for (const being of world.beings) {
    const dv = Math.hypot(being.x - gaia.volcanoX, being.z - gaia.volcanoZ);
    if (dv < 13 && being.species !== 'pollinator') {
      being.mood = 'Alert';
      being.memoryText = 'Moved downslope as Mount Ignis erupted';
      const dx = being.x - gaia.volcanoX;
      const dz = being.z - gaia.volcanoZ;
      being.heading = Math.atan2(dz, dx);
    }
  }

  pushEvent(
    world,
    'volcano',
    `Mount Ignis erupted (#${gaia.eruptionCount}), enriching island soils & recharging Power of Life.`,
  );
}

export function channelPowerOfLife(
  world: LifeWorldState,
  source: 'manual' | 'auto' = 'manual',
): { activated: boolean; spent: number } {
  const cost = 18;
  if (world.gaia.powerOfLife < cost) {
    return { activated: false, spent: 0 };
  }

  world.gaia.powerOfLife = Math.max(0, world.gaia.powerOfLife - cost);
  world.gaia.pulseEnergy = 1.0;
  world.gaia.pulseRadius = 0.5;
  world.gaia.lastStewardTime = world.simTime;
  world.gaia.lastStewardAction =
    source === 'auto'
      ? 'Channeled Power of Life surge'
      : 'Manual Power of Life surge';

  for (const patch of world.flora) {
    patch.nutrition = Math.min(patch.maxNutrition, patch.nutrition + 24);
  }
  for (const being of world.beings) {
    being.health = Math.min(100, being.health + 24);
    being.energy = Math.min(100, being.energy + 18);
    being.hydration = Math.min(100, being.hydration + 16);
    being.awareness = Math.min(100, being.awareness + 12);
    if (being.state !== 'Fleeing' && being.state !== 'Hunting') {
      being.mood = 'Awakened';
      being.memoryText = 'Invigorated by golden Power of Life from Gaia';
    }
  }

  // Emit golden Power of Life beams to nearest / lowest-vitality beings
  const prioritized = [...world.beings]
    .sort((a, b) => a.health + a.energy - (b.health + b.energy))
    .slice(0, 10);
  for (const target of prioritized) {
    world.gaia.links.unshift({
      fromX: world.gaia.sanctuaryX,
      fromY: world.gaia.sanctuaryY + 3.85,
      fromZ: world.gaia.sanctuaryZ,
      toX: target.x,
      toY: target.y + (target.species === 'pollinator' ? 0.25 : 0.9),
      toZ: target.z,
      kind: 'life',
      strength: 1.0,
    });
  }
  if (world.gaia.links.length > 48) {
    world.gaia.links.length = 48;
  }

  world.gaia.biosphereAwareness = Math.min(100, world.gaia.biosphereAwareness + 10);
  world.gaia.mycelialFlow = Math.min(100, world.gaia.mycelialFlow + 16);
  pushEvent(
    world,
    source === 'auto' ? 'steward' : 'gaia',
    source === 'auto'
      ? 'Island Auto-Steward channeled Power of Life across flora and all species.'
      : 'Channeled Power of Life to revitalize flora, waters, and living beings.',
  );
  return { activated: true, spent: cost };
}

export function boostBeing(world: LifeWorldState, id: string): boolean {
  const b = world.beings.find((item) => item.id === id);
  if (!b) return false;
  b.energy = 100;
  b.hydration = 100;
  b.health = 100;
  b.awareness = Math.min(100, b.awareness + 10);
  b.mood = 'Awakened';
  b.memoryText = 'Received restorative biosphere nourishment';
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

  // Advance gentle seasonal cycle, Gaia pulse wave & live volcano geothermal activity
  const gaia = world.gaia;
  gaia.seasonPhase = (gaia.seasonPhase + dt * 0.0045) % 1;
  gaia.volcanoActivity = Math.min(
    100,
    gaia.volcanoActivity + (1.4 + controls.gaiaResonance * 0.45) * dt,
  );
  if (gaia.eruptionEnergy > 0.005) {
    gaia.eruptionEnergy = Math.max(0, gaia.eruptionEnergy - 0.16 * dt);
  }
  if (world.simTime >= gaia.nextAutoEruptionTime || gaia.volcanoActivity >= 99) {
    triggerVolcanoEruption(world);
  }

  if (gaia.pulseEnergy > 0.01) {
    gaia.pulseRadius += 22 * dt;
    gaia.pulseEnergy = Math.max(0, gaia.pulseEnergy - 0.36 * dt);
  } else if (world.simTime >= gaia.nextAutoPulseTime) {
    gaia.pulseEnergy = 0.85;
    gaia.pulseRadius = 0.5;
    gaia.nextAutoPulseTime = world.simTime + 26;
    pushEvent(
      world,
      'gaia',
      'Earth’s mycelial network sent a natural rhythmic pulse.',
    );
  }

  const biome = BIOME_PRESETS[controls.biome];
  const rng = createSeededRng(
    controls.seed * 31 + Math.floor(world.simTime * 1000) + world.beings.length,
  );

  // 1. Regrow flora patches modulated by sunlight, rainfall, season & mycelial resonance
  const seasonBoost = getSeasonGrowthMultiplier(gaia.seasonPhase);
  const mycelialBonus = 1 + (controls.gaiaResonance - 0.5) * 0.25;
  const regrowthRate =
    4.2 * controls.sunlight * controls.rainfall * seasonBoost * mycelialBonus;
  for (let i = 0; i < world.flora.length; i++) {
    const patch = world.flora[i];
    if (patch.nutrition < patch.maxNutrition) {
      patch.nutrition = Math.min(
        patch.maxNutrition,
        patch.nutrition + regrowthRate * dt,
      );
    }
  }

  // 2. Step each living being & collect active consciousness links
  const newOffspring: LivingBeing[] = [];
  const deadIds = new Set<string>();
  const activeLinks: ConsciousLink[] = [];
  const MAX_LINKS = 48;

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

    // Check distance from sanctuary & expanding Gaia pulse wave
    const distToSanctuary = Math.hypot(
      b.x - gaia.sanctuaryX,
      b.z - gaia.sanctuaryZ,
    );
    if (
      gaia.pulseEnergy > 0.2 &&
      Math.abs(distToSanctuary - gaia.pulseRadius) < 3.0
    ) {
      b.awareness = Math.min(100, b.awareness + 6.5 * controls.gaiaResonance * dt);
      b.health = Math.min(100, b.health + 2.5 * dt);
    }

    let targetX: number | null = null;
    let targetZ: number | null = null;
    let speedFactor = 1.0;

    if (b.species === 'herbivore') {
      // Awareness improves early predator detection
      const detectRange = 10.5 + b.awareness * 0.065;
      let nearestPred: LivingBeing | null = null;
      let nearestPredDist = detectRange;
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
        b.mood = 'Alert';
        b.memoryText = `Sensed ${nearestPred.name} and alerted nearby kin`;
        const dx = b.x - nearestPred.x;
        const dz = b.z - nearestPred.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        targetX = b.x + (dx / len) * 10;
        targetZ = b.z + (dz / len) * 10;
        speedFactor = 1.45;

        // Emit warning link to nearest kin within 10m
        if (activeLinks.length < MAX_LINKS) {
          for (let j = 0; j < world.beings.length; j++) {
            const kin = world.beings[j];
            if (kin.id === b.id || kin.species !== 'herbivore') continue;
            if (Math.hypot(kin.x - b.x, kin.z - b.z) < 9.5) {
              activeLinks.push({
                fromX: b.x,
                fromY: b.y + 0.9,
                fromZ: b.z,
                toX: kin.x,
                toY: kin.y + 0.9,
                toZ: kin.z,
                kind: 'warning',
                strength: 0.9,
              });
              break;
            }
          }
        }
      } else if (b.hydration < 42) {
        b.state = 'Seeking Water';
        b.mood = 'Curious';
        const dvWater = Math.hypot(b.x - gaia.volcanoX, b.z - gaia.volcanoZ);
        if (dvWater < 40) {
          const dx = b.x - gaia.volcanoX;
          const dz = b.z - gaia.volcanoZ;
          const len = Math.max(0.01, dvWater);
          targetX = gaia.volcanoX + (dx / len) * 30;
          targetZ = gaia.volcanoZ + (dz / len) * 30;
        } else {
          const r = Math.hypot(b.x, b.z);
          if (r > 12) {
            targetX = 0;
            targetZ = 0;
          } else {
            targetX = b.x * 1.1;
            targetZ = b.z * 1.1;
          }
        }
        const localH = terrainHeightAt(b.x, b.z, controls.seed, controls.biome);
        if (localH <= biome.waterLevel + 0.55) {
          b.hydration = Math.min(100, b.hydration + 32 * dt);
          b.memoryText = 'Drank cool spring water from the shoreline';
          speedFactor = 0.2;
        }
      } else if (b.energy < 74) {
        b.state = 'Foraging';
        b.mood = 'Serene';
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
            b.memoryText = 'Grazed sweet meadow leaves';
            speedFactor = 0.18;
          } else {
            targetX = bestPatch.x;
            targetZ = bestPatch.z;
            speedFactor = 1.05;
          }
        }
      } else if (distToSanctuary < 11.5) {
        // Commune gently near Heart of Gaia
        b.state = 'Communing';
        b.mood = 'Awakened';
        b.awareness = Math.min(100, b.awareness + 4.5 * controls.gaiaResonance * dt);
        b.memoryText = 'Resting in resonance by Heart of Gaia';
        targetX = gaia.sanctuaryX;
        targetZ = gaia.sanctuaryZ;
        speedFactor = distToSanctuary > 4.2 ? 0.55 : 0.15;
        if (activeLinks.length < MAX_LINKS) {
          activeLinks.push({
            fromX: b.x,
            fromY: b.y + 0.9,
            fromZ: b.z,
            toX: gaia.sanctuaryX,
            toY: gaia.sanctuaryY + 3.8,
            toZ: gaia.sanctuaryZ,
            kind: 'gaia',
            strength: 0.8,
          });
        }
      } else {
        // Check for nearby kin to bond with
        let nearestKin: LivingBeing | null = null;
        let kinDist = 8.5;
        for (let j = 0; j < world.beings.length; j++) {
          const other = world.beings[j];
          if (other.id === b.id || other.species !== 'herbivore') continue;
          const d = Math.hypot(other.x - b.x, other.z - b.z);
          if (d < kinDist) {
            kinDist = d;
            nearestKin = other;
          }
        }

        if (nearestKin) {
          b.state = 'Bonding';
          b.mood = 'Bonded';
          b.bondPartnerId = nearestKin.id;
          b.awareness = Math.min(100, b.awareness + 2.2 * controls.gaiaResonance * dt);
          b.memoryText = `Walking in calm kinship with ${nearestKin.name}`;
          targetX = nearestKin.x;
          targetZ = nearestKin.z;
          speedFactor = kinDist > 2.6 ? 0.65 : 0.25;
          if (activeLinks.length < MAX_LINKS && b.id < nearestKin.id) {
            activeLinks.push({
              fromX: b.x,
              fromY: b.y + 0.85,
              fromZ: b.z,
              toX: nearestKin.x,
              toY: nearestKin.y + 0.85,
              toZ: nearestKin.z,
              kind: 'kinship',
              strength: 0.75,
            });
          }
        } else {
          b.state = 'Resting';
          b.mood = b.awareness > 68 ? 'Awakened' : 'Serene';
          b.bondPartnerId = null;
          speedFactor = 0.45;
        }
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
          Math.min(100, b.awareness * 0.65 + 15),
        );
        child.memoryText = `Born of ${b.name} under ${getSeasonName(gaia.seasonPhase)}`;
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
        b.mood = 'Curious';
        const dvWater = Math.hypot(b.x - gaia.volcanoX, b.z - gaia.volcanoZ);
        if (dvWater < 40) {
          const dx = b.x - gaia.volcanoX;
          const dz = b.z - gaia.volcanoZ;
          const len = Math.max(0.01, dvWater);
          targetX = gaia.volcanoX + (dx / len) * 30;
          targetZ = gaia.volcanoZ + (dz / len) * 30;
        } else {
          targetX = 0;
          targetZ = 0;
        }
        const localH = terrainHeightAt(b.x, b.z, controls.seed, controls.biome);
        if (localH <= biome.waterLevel + 0.55) {
          b.hydration = Math.min(100, b.hydration + 30 * dt);
          b.memoryText = 'Paused to drink at the quiet water edge';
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
          b.mood = 'Alert';
          if (preyDist < 1.45) {
            deadIds.add(prey.id);
            world.totalDeaths += 1;
            b.energy = Math.min(100, b.energy + 48);
            b.memoryText = `Completed cycle with ${prey.name}`;
            pushEvent(world, 'hunt', `${b.name} hunted ${prey.name}.`);
            speedFactor = 0.3;
          } else {
            targetX = prey.x;
            targetZ = prey.z;
            speedFactor = 1.32;
          }
        } else {
          b.state = 'Foraging';
          b.mood = 'Curious';
          speedFactor = 0.85;
        }
      } else if (distToSanctuary < 11) {
        b.state = 'Communing';
        b.mood = 'Awakened';
        b.awareness = Math.min(100, b.awareness + 3.6 * controls.gaiaResonance * dt);
        b.memoryText = 'Silently attuned to Earth’s heartbeat';
        speedFactor = 0.28;
        if (activeLinks.length < MAX_LINKS) {
          activeLinks.push({
            fromX: b.x,
            fromY: b.y + 0.9,
            fromZ: b.z,
            toX: gaia.sanctuaryX,
            toY: gaia.sanctuaryY + 3.8,
            toZ: gaia.sanctuaryZ,
            kind: 'gaia',
            strength: 0.7,
          });
        }
      } else {
        b.state = 'Resting';
        b.mood = b.awareness > 68 ? 'Awakened' : 'Serene';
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
          Math.min(100, b.awareness * 0.65 + 14),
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
      // Pollinators weave living symbiosis between groves and the Heart of Gaia
      b.state = distToSanctuary < 9 ? 'Communing' : 'Pollinating';
      b.mood = b.awareness > 65 ? 'Awakened' : 'Curious';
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
            targetFlora.nutrition + 10 * controls.gaiaResonance * dt,
          );
          b.energy = Math.min(100, b.energy + 8 * dt);
          b.awareness = Math.min(100, b.awareness + 2.8 * controls.gaiaResonance * dt);
          b.memoryText = 'Carried living pollen across sunlit canopy';
          if (activeLinks.length < MAX_LINKS) {
            activeLinks.push({
              fromX: b.x,
              fromY: b.y,
              fromZ: b.z,
              toX: targetFlora.x,
              toY: targetFlora.y + 1.4,
              toZ: targetFlora.z,
              kind: 'symbiosis',
              strength: 0.72,
            });
          }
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
          undefined,
          undefined,
          Math.min(100, b.awareness * 0.7 + 16),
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

    // Soft circular planetary boundary + caldera/water avoidance
    const r = Math.hypot(b.x, b.z);
    if (r > HABITABLE_RADIUS) {
      const nx = b.x / r;
      const nz = b.z / r;
      b.x = nx * HABITABLE_RADIUS;
      b.z = nz * HABITABLE_RADIUS;
      b.heading = Math.atan2(-nz, -nx) + (rng() - 0.5) * 0.6;
    }

    // Keep land creatures safely outside the molten volcanic crater rim
    const dv = Math.hypot(b.x - gaia.volcanoX, b.z - gaia.volcanoZ);
    if (b.species !== 'pollinator' && dv < 8.2) {
      const dx = b.x - gaia.volcanoX;
      const dz = b.z - gaia.volcanoZ;
      const len = Math.max(0.01, dv);
      b.x = gaia.volcanoX + (dx / len) * 8.2;
      b.z = gaia.volcanoZ + (dz / len) * 8.2;
      b.heading = Math.atan2(dz, dx) + (rng() - 0.5) * 0.4;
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
        // Steer back toward nearest island center (Gaia or Volcano)
        const onVolcSide = dv < r;
        const cx = onVolcSide ? gaia.volcanoX : 0;
        const cz = onVolcSide ? gaia.volcanoZ : 0;
        b.heading = Math.atan2(cz - b.z, cx - b.x) + (rng() - 0.5) * 0.35;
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

  gaia.links = activeLinks;
  const metrics = computeGaiaMetrics(
    world.beings,
    world.flora,
    controls,
    activeLinks,
  );
  gaia.harmonyIndex = metrics.harmonyIndex;
  gaia.mycelialFlow = metrics.mycelialFlow;
  gaia.biosphereAwareness = metrics.biosphereAwareness;

  // 3. Real Power of Life accumulation & Autonomous Island Stewardship
  let herbivores = 0;
  let predators = 0;
  let pollinators = 0;
  let communingCount = 0;
  let totalHydration = 0;
  let minVitalityBeing: LivingBeing | null = null;
  let minVitality = Infinity;

  for (let i = 0; i < world.beings.length; i++) {
    const b = world.beings[i];
    if (b.species === 'herbivore') herbivores++;
    else if (b.species === 'predator') predators++;
    else pollinators++;
    if (b.state === 'Communing') communingCount++;
    totalHydration += b.hydration;
    const vitality = b.health + b.energy;
    if (vitality < minVitality) {
      minVitality = vitality;
      minVitalityBeing = b;
    }
  }

  const avgFlora =
    world.flora.length > 0
      ? world.flora.reduce((acc, f) => acc + f.nutrition, 0) / world.flora.length
      : 0;
  const avgHydration =
    world.beings.length > 0 ? totalHydration / world.beings.length : 100;

  // Sunlit flora, pollinators, mycelial flow & communing creatures generate Power of Life
  const floraYield = (avgFlora / 100) * 1.45 * controls.sunlight;
  const pollinatorYield = Math.min(1.6, pollinators * 0.16);
  const communeYield = Math.min(1.5, communingCount * 0.35 * controls.gaiaResonance);
  const mycelialYield = (gaia.mycelialFlow / 100) * 0.55;
  const entropyDrain = 0.55 + Math.max(0, 50 - avgFlora) * 0.012;
  const netPowerFlux =
    floraYield + pollinatorYield + communeYield + mycelialYield - entropyDrain;

  gaia.powerFlux = Number(netPowerFlux.toFixed(2));
  gaia.powerOfLife = Math.max(
    0,
    Math.min(100, gaia.powerOfLife + netPowerFlux * dt),
  );
  gaia.stewardCooldown = Math.max(0, gaia.stewardCooldown - dt);

  // Sustain golden 'life' conduits visually for 2.8s after a stewardship surge
  if (world.simTime - gaia.lastStewardTime < 2.8) {
    const beamTargets = world.beings.slice(0, 6);
    for (let i = 0; i < beamTargets.length && activeLinks.length < MAX_LINKS; i++) {
      const target = beamTargets[i];
      activeLinks.push({
        fromX: gaia.sanctuaryX,
        fromY: gaia.sanctuaryY + 3.85,
        fromZ: gaia.sanctuaryZ,
        toX: target.x,
        toY: target.y + (target.species === 'pollinator' ? 0.25 : 0.9),
        toZ: target.z,
        kind: 'life',
        strength: 0.95,
      });
    }
  }

  // Real Autonomous Island Management (spends accumulated Power of Life)
  if (controls.autoManage && gaia.stewardCooldown <= 0) {
    const capacity = Math.max(0, controls.maxPopulation - world.beings.length);
    const endangeredSpecies: SpeciesId | null =
      herbivores < 5
        ? 'herbivore'
        : pollinators < 3
          ? 'pollinator'
          : predators < 2
            ? 'predator'
            : null;

    if (endangeredSpecies && capacity > 0 && gaia.powerOfLife >= 24) {
      const count = Math.min(
        endangeredSpecies === 'predator' ? 1 : 2,
        capacity,
      );
      gaia.powerOfLife -= 24;
      gaia.stewardCooldown = 7.5;
      gaia.lastStewardTime = world.simTime;
      gaia.pulseEnergy = Math.max(gaia.pulseEnergy, 0.72);
      gaia.pulseRadius = 0.5;
      for (let k = 0; k < count; k++) {
        const island = k % 2 === 1 ? 'volcano' : 'gaia';
        const [sx, sz] = findDrySpawnPoint(
          controls,
          rng,
          island === 'volcano' ? 12.5 : 6,
          island === 'volcano' ? 25 : 36,
          island,
        );
        const newborn = createBeing(
          world.nextEntitySeq++,
          endangeredSpecies,
          sx,
          sz,
          controls,
          1,
          rng,
          undefined,
          undefined,
          46,
        );
        newborn.mood = 'Awakened';
        newborn.memoryText = 'Awakened by Gaia Auto-Steward to keep island balance';
        world.beings.push(newborn);
        world.totalBirths += 1;
        if (activeLinks.length < MAX_LINKS) {
          activeLinks.push({
            fromX: gaia.sanctuaryX,
            fromY: gaia.sanctuaryY + 3.85,
            fromZ: gaia.sanctuaryZ,
            toX: newborn.x,
            toY: newborn.y + (newborn.species === 'pollinator' ? 0.25 : 0.9),
            toZ: newborn.z,
            kind: 'life',
            strength: 1.0,
          });
        }
      }
      const label =
        endangeredSpecies === 'herbivore'
          ? 'herbivores'
          : endangeredSpecies === 'predator'
            ? 'predators'
            : 'pollinators';
      gaia.lastStewardAction = `Awakened ${count} ${label}`;
      pushEvent(
        world,
        'steward',
        `Auto-Steward spent 24 Power of Life to restore ${count} ${label}.`,
      );
    } else if (avgFlora < 42 && gaia.powerOfLife >= 20) {
      gaia.powerOfLife -= 20;
      gaia.stewardCooldown = 8.0;
      gaia.lastStewardTime = world.simTime;
      for (const patch of world.flora) {
        patch.nutrition = Math.min(patch.maxNutrition, patch.nutrition + 34);
      }
      for (const being of world.beings) {
        being.hydration = Math.min(100, being.hydration + 18);
      }
      gaia.lastStewardAction = 'Restored depleted flora groves';
      pushEvent(
        world,
        'steward',
        'Auto-Steward spent 20 Power of Life to regrow island flora.',
      );
    } else if (avgHydration < 42 && gaia.powerOfLife >= 16) {
      gaia.powerOfLife -= 16;
      gaia.stewardCooldown = 7.0;
      gaia.lastStewardTime = world.simTime;
      for (const being of world.beings) {
        being.hydration = Math.min(100, being.hydration + 30);
      }
      gaia.lastStewardAction = 'Replenished island springs';
      pushEvent(
        world,
        'steward',
        'Auto-Steward spent 16 Power of Life to replenish island water springs.',
      );
    } else if (
      predators > Math.max(2, herbivores * 0.65) &&
      herbivores < 8 &&
      gaia.powerOfLife >= 18
    ) {
      gaia.powerOfLife -= 18;
      gaia.stewardCooldown = 8.5;
      gaia.lastStewardTime = world.simTime;
      for (const being of world.beings) {
        if (being.species === 'herbivore') {
          being.health = Math.min(100, being.health + 22);
          being.energy = Math.min(100, being.energy + 18);
        } else if (being.species === 'predator') {
          being.energy = Math.min(100, being.energy + 22);
          being.mood = 'Serene';
        }
      }
      gaia.lastStewardAction = 'Calmed predator-prey pressure';
      pushEvent(
        world,
        'steward',
        'Auto-Steward spent 18 Power of Life to soothe predator-prey balance.',
      );
    } else if (
      gaia.powerOfLife >= 94 &&
      (avgFlora < 86 || (minVitalityBeing && minVitality < 145))
    ) {
      channelPowerOfLife(world, 'auto');
      gaia.stewardCooldown = 10.0;
    }
  }

  // Record population & consciousness sample every 1.2 sim seconds
  if (world.simTime - world.lastSampleTime >= 1.2) {
    world.lastSampleTime = world.simTime;
    world.history.push({
      time: world.simTime,
      herbivores,
      predators,
      pollinators,
      avgFlora,
      harmony: gaia.harmonyIndex,
      awareness: gaia.biosphereAwareness,
    });
    if (world.history.length > 60) {
      world.history.shift();
    }
  }
}
