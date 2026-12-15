export type ColorPaletteId =
  | 'celestial-gold'
  | 'nebula-amethyst'
  | 'emerald-aurora'
  | 'solar-crimson';

export type ClusterId =
  | 'overview'
  | 'tower-of-life'
  | 'solar-system'
  | 'nebula-nexus'
  | 'aether-crown';

export interface ColorPalette {
  id: ColorPaletteId;
  name: string;
  subtitle: string;
  coreColor: string;
  midColor: string;
  outerColor: string;
  towerNodeColor: string;
  conduitColor: string;
  accentHex: string;
  swatches: [string, string, string];
}

export interface ClusterPreset {
  id: ClusterId;
  name: string;
  sector: string;
  description: string;
  cameraPos: [number, number, number];
  targetPos: [number, number, number];
  distanceLy: string;
  stellarCount: string;
}

export interface TowerNodeDef {
  id: string;
  name: string;
  aspect: string;
  tier: number;
  position: [number, number, number];
  radius: number;
  edges: string[];
}

export interface StarConduitDef {
  id: string;
  fromNodeId: string;
  clusterId: ClusterId;
  targetPosition: [number, number, number];
  label: string;
}

export interface PlanetDef {
  id: string;
  name: string;
  orbitRadius: number;
  radius: number;
  orbitSpeed: number;
  rotationSpeed: number;
  initialPhase: number;
  inclination: number;
  colorPrimary: string;
  colorSecondary: string;
  hasRings?: boolean;
  hasMoon?: boolean;
  orbitalPeriodDays: number;
  distanceAu: number;
  classification: string;
}

export interface SimulationParams {
  particleSpeed: number;
  orbitSpeed: number;
  particleScale: number;
  bloomEnabled: boolean;
  bloomStrength: number;
  bloomRadius: number;
  bloomThreshold: number;
  paletteId: ColorPaletteId;
  showConduits: boolean;
  showOrbits: boolean;
  showParticles: boolean;
  paused: boolean;
}

export interface InspectableEntity {
  id: string;
  name: string;
  kind: 'Tower Node' | 'Planet' | 'Star Cluster' | 'Solar Core';
  subtitle: string;
  metrics: Array<{ label: string; value: string }>;
  clusterId?: ClusterId;
}

export const COLOR_PALETTES: Record<ColorPaletteId, ColorPalette> = {
  'celestial-gold': {
    id: 'celestial-gold',
    name: 'Celestial Gold & Azure',
    subtitle: 'Solar amber core with deep sapphire arms',
    coreColor: '#ffcf6e',
    midColor: '#38bdf8',
    outerColor: '#312e81',
    towerNodeColor: '#fbbf24',
    conduitColor: '#67e8f9',
    accentHex: '#38bdf8',
    swatches: ['#ffcf6e', '#38bdf8', '#312e81'],
  },
  'nebula-amethyst': {
    id: 'nebula-amethyst',
    name: 'Nebula Amethyst & Rose',
    subtitle: 'Violet ionized clouds and starlight rose',
    coreColor: '#fde68a',
    midColor: '#e879f9',
    outerColor: '#4c1d95',
    towerNodeColor: '#f472b6',
    conduitColor: '#c084fc',
    accentHex: '#e879f9',
    swatches: ['#fde68a', '#e879f9', '#4c1d95'],
  },
  'emerald-aurora': {
    id: 'emerald-aurora',
    name: 'Emerald Aurora',
    subtitle: 'Bioluminescent teal core with icy cobalt',
    coreColor: '#a7f3d0',
    midColor: '#10b981',
    outerColor: '#0f766e',
    towerNodeColor: '#34d399',
    conduitColor: '#5eead4',
    accentHex: '#10b981',
    swatches: ['#a7f3d0', '#10b981', '#0f766e'],
  },
  'solar-crimson': {
    id: 'solar-crimson',
    name: 'Solar Flare Crimson',
    subtitle: 'White-hot core with molten ember spirals',
    coreColor: '#fef08a',
    midColor: '#f97316',
    outerColor: '#881337',
    towerNodeColor: '#fb923c',
    conduitColor: '#fda4af',
    accentHex: '#f97316',
    swatches: ['#fef08a', '#f97316', '#881337'],
  },
};

export const CLUSTER_PRESETS: ClusterPreset[] = [
  {
    id: 'overview',
    name: 'Galactic Overview',
    sector: 'Sector 00 · Core Axis',
    description:
      'Full spiral galaxy disc anchored by the central Tower of Life and outward stellar conduits.',
    cameraPos: [-8, 58, 108],
    targetPos: [-4, 3, 0],
    distanceLy: '105,000 ly',
    stellarCount: '18,000+ energy nodes',
  },
  {
    id: 'tower-of-life',
    name: 'Tower of Life',
    sector: 'Axis Mundi · 10 Sephiroth',
    description:
      'Ten harmonic celestial nodes linked by helical resonance tubes across three vertical pillars.',
    cameraPos: [25, 11, 40],
    targetPos: [-2, 3, 0],
    distanceLy: '0 ly (Origin)',
    stellarCount: '10 primary nodes',
  },
  {
    id: 'solar-system',
    name: 'Solar System',
    sector: 'Orion Spur · Helios Link',
    description:
      'Animated heliocentric system showing eight planetary orbits, lunar resonance, and the asteroid belt.',
    cameraPos: [65, 22, 60],
    targetPos: [38, 2, 24],
    distanceLy: '26,600 ly',
    stellarCount: '1 G2V Star · 8 Planets',
  },
  {
    id: 'nebula-nexus',
    name: 'Nebula Nexus',
    sector: 'Perseus Arm · Binary Well',
    description:
      'Twin pulsar binary star cluster bound to the western pillar with counter-rotating plasma rings.',
    cameraPos: [-65, 19, -2],
    targetPos: [-46, 7.5, -22],
    distanceLy: '41,200 ly',
    stellarCount: 'Binary Pulsar · 3 Worlds',
  },
  {
    id: 'aether-crown',
    name: 'Aether Crown',
    sector: 'Zenith Halo · Upper Lattice',
    description:
      'High-altitude luminous hyper-giant surrounded by crystalline astrolabe rings above the galactic plane.',
    cameraPos: [21, 39, -13],
    targetPos: [6, 30, -34],
    distanceLy: '58,900 ly',
    stellarCount: 'O-Type Giant · 4 Satellites',
  },
];

export const SOLAR_SYSTEM_CENTER: [number, number, number] = [42, 2, 24];
export const NEBULA_NEXUS_CENTER: [number, number, number] = [-46, 7.5, -22];
export const AETHER_CROWN_CENTER: [number, number, number] = [6, 30, -34];

export const TOWER_NODES: TowerNodeDef[] = [
  {
    id: 'malkuth',
    name: 'Malkuth',
    aspect: 'Galactic Root Plinth',
    tier: 1,
    position: [0, -13, 0],
    radius: 1.55,
    edges: ['yesod', 'hod', 'netzach'],
  },
  {
    id: 'yesod',
    name: 'Yesod',
    aspect: 'Foundation Harmonic',
    tier: 2,
    position: [0, -7, 0],
    radius: 1.3,
    edges: ['malkuth', 'hod', 'netzach', 'tiferet'],
  },
  {
    id: 'hod',
    name: 'Hod',
    aspect: 'Western Resonance',
    tier: 3,
    position: [-5.6, -2.5, 3.2],
    radius: 1.15,
    edges: ['malkuth', 'yesod', 'netzach', 'tiferet', 'gevurah'],
  },
  {
    id: 'netzach',
    name: 'Netzach',
    aspect: 'Eastern Persistence',
    tier: 3,
    position: [5.6, -2.5, -3.2],
    radius: 1.15,
    edges: ['malkuth', 'yesod', 'hod', 'tiferet', 'chesed'],
  },
  {
    id: 'tiferet',
    name: 'Tiferet',
    aspect: 'Solar Equilibrium Heart',
    tier: 4,
    position: [0, 3, 0],
    radius: 1.8,
    edges: ['yesod', 'hod', 'netzach', 'gevurah', 'chesed', 'binah', 'chokhmah', 'keter'],
  },
  {
    id: 'gevurah',
    name: 'Gevurah',
    aspect: 'Stellar Forge Pillar',
    tier: 5,
    position: [-6.0, 8.5, -3.0],
    radius: 1.25,
    edges: ['hod', 'tiferet', 'chesed', 'binah'],
  },
  {
    id: 'chesed',
    name: 'Chesed',
    aspect: 'Expansion Pillar',
    tier: 5,
    position: [6.0, 8.5, 3.0],
    radius: 1.25,
    edges: ['netzach', 'tiferet', 'gevurah', 'chokhmah'],
  },
  {
    id: 'binah',
    name: 'Binah',
    aspect: 'Deep Field Understanding',
    tier: 6,
    position: [-4.8, 14.5, 2.5],
    radius: 1.35,
    edges: ['tiferet', 'gevurah', 'chokhmah', 'keter'],
  },
  {
    id: 'chokhmah',
    name: 'Chokhmah',
    aspect: 'Radiant Wisdom',
    tier: 6,
    position: [4.8, 14.5, -2.5],
    radius: 1.35,
    edges: ['tiferet', 'chesed', 'binah', 'keter'],
  },
  {
    id: 'keter',
    name: 'Keter',
    aspect: 'Aether Crown Apex',
    tier: 7,
    position: [0, 20.5, 0],
    radius: 1.9,
    edges: ['tiferet', 'binah', 'chokhmah'],
  },
];

export const STAR_CONDUITS: StarConduitDef[] = [
  {
    id: 'conduit-solar-primary',
    fromNodeId: 'tiferet',
    clusterId: 'solar-system',
    targetPosition: SOLAR_SYSTEM_CENTER,
    label: 'Helios Energy Conduit',
  },
  {
    id: 'conduit-solar-secondary',
    fromNodeId: 'chesed',
    clusterId: 'solar-system',
    targetPosition: SOLAR_SYSTEM_CENTER,
    label: 'Orion Spur Bridge',
  },
  {
    id: 'conduit-nebula-primary',
    fromNodeId: 'gevurah',
    clusterId: 'nebula-nexus',
    targetPosition: NEBULA_NEXUS_CENTER,
    label: 'Perseus Ion Stream',
  },
  {
    id: 'conduit-nebula-secondary',
    fromNodeId: 'binah',
    clusterId: 'nebula-nexus',
    targetPosition: NEBULA_NEXUS_CENTER,
    label: 'Binary Well Filament',
  },
  {
    id: 'conduit-crown-primary',
    fromNodeId: 'keter',
    clusterId: 'aether-crown',
    targetPosition: AETHER_CROWN_CENTER,
    label: 'Zenith Crown Beam',
  },
  {
    id: 'conduit-crown-secondary',
    fromNodeId: 'chokhmah',
    clusterId: 'aether-crown',
    targetPosition: AETHER_CROWN_CENTER,
    label: 'Halo Resonance Arc',
  },
];

export const SOLAR_PLANETS: PlanetDef[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    orbitRadius: 4.5,
    radius: 0.24,
    orbitSpeed: 1.65,
    rotationSpeed: 0.4,
    initialPhase: 0.4,
    inclination: 0.05,
    colorPrimary: '#b8b2a6',
    colorSecondary: '#736d64',
    orbitalPeriodDays: 88,
    distanceAu: 0.39,
    classification: 'Terrestrial Planet',
  },
  {
    id: 'venus',
    name: 'Venus',
    orbitRadius: 6.2,
    radius: 0.38,
    orbitSpeed: 1.22,
    rotationSpeed: -0.25,
    initialPhase: 2.1,
    inclination: 0.03,
    colorPrimary: '#e9c46a',
    colorSecondary: '#b5833b',
    orbitalPeriodDays: 225,
    distanceAu: 0.72,
    classification: 'Terrestrial Planet',
  },
  {
    id: 'earth',
    name: 'Earth',
    orbitRadius: 8.2,
    radius: 0.42,
    orbitSpeed: 0.95,
    rotationSpeed: 1.3,
    initialPhase: 4.0,
    inclination: 0.0,
    colorPrimary: '#2563eb',
    colorSecondary: '#34d399',
    hasMoon: true,
    orbitalPeriodDays: 365,
    distanceAu: 1.0,
    classification: 'Oceanic Terrestrial',
  },
  {
    id: 'mars',
    name: 'Mars',
    orbitRadius: 10.2,
    radius: 0.31,
    orbitSpeed: 0.76,
    rotationSpeed: 1.15,
    initialPhase: 1.1,
    inclination: 0.04,
    colorPrimary: '#d96b43',
    colorSecondary: '#8c3720',
    orbitalPeriodDays: 687,
    distanceAu: 1.52,
    classification: 'Terrestrial Planet',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    orbitRadius: 13.8,
    radius: 0.96,
    orbitSpeed: 0.44,
    rotationSpeed: 2.2,
    initialPhase: 5.2,
    inclination: 0.02,
    colorPrimary: '#e2b887',
    colorSecondary: '#a96841',
    orbitalPeriodDays: 4333,
    distanceAu: 5.2,
    classification: 'Gas Giant',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    orbitRadius: 17.2,
    radius: 0.8,
    orbitSpeed: 0.32,
    rotationSpeed: 1.9,
    initialPhase: 2.8,
    inclination: 0.045,
    colorPrimary: '#ecd29b',
    colorSecondary: '#b49257',
    hasRings: true,
    orbitalPeriodDays: 10759,
    distanceAu: 9.58,
    classification: 'Ringed Gas Giant',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    orbitRadius: 20.0,
    radius: 0.56,
    orbitSpeed: 0.22,
    rotationSpeed: -1.4,
    initialPhase: 0.9,
    inclination: 0.03,
    colorPrimary: '#7dd3fc',
    colorSecondary: '#38bdf8',
    orbitalPeriodDays: 30687,
    distanceAu: 19.2,
    classification: 'Ice Giant',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    orbitRadius: 22.6,
    radius: 0.54,
    orbitSpeed: 0.16,
    rotationSpeed: 1.5,
    initialPhase: 3.7,
    inclination: 0.035,
    colorPrimary: '#3b82f6',
    colorSecondary: '#1d4ed8',
    orbitalPeriodDays: 60190,
    distanceAu: 30.05,
    classification: 'Ice Giant',
  },
];

export const DEFAULT_SIMULATION_PARAMS: SimulationParams = {
  particleSpeed: 1.0,
  orbitSpeed: 1.0,
  particleScale: 1.0,
  bloomEnabled: true,
  bloomStrength: 1.15,
  bloomRadius: 0.55,
  bloomThreshold: 0.24,
  paletteId: 'celestial-gold',
  showConduits: true,
  showOrbits: true,
  showParticles: true,
  paused: false,
};

export function computeOrbitalPosition(
  orbitRadius: number,
  orbitSpeed: number,
  elapsedTime: number,
  initialPhase: number,
  inclination = 0,
): [number, number, number] {
  const angle = initialPhase + elapsedTime * orbitSpeed;
  const x = Math.cos(angle) * orbitRadius;
  const zFlat = Math.sin(angle) * orbitRadius;
  const y = Math.sin(angle) * orbitRadius * Math.sin(inclination);
  const z = zFlat * Math.cos(inclination);
  return [x, y, z];
}

export function dampScalar(
  current: number,
  target: number,
  lambda: number,
  dt: number,
): number {
  const clampedDt = Math.max(0, Math.min(dt, 0.25));
  const factor = 1 - Math.exp(-lambda * clampedDt);
  return current + (target - current) * factor;
}

export function clampSimulationParams(
  params: SimulationParams,
): SimulationParams {
  return {
    ...params,
    particleSpeed: Math.max(0, Math.min(3, params.particleSpeed)),
    orbitSpeed: Math.max(0, Math.min(3, params.orbitSpeed)),
    particleScale: Math.max(0.4, Math.min(2.2, params.particleScale)),
    bloomStrength: Math.max(0, Math.min(3, params.bloomStrength)),
    bloomRadius: Math.max(0, Math.min(1.5, params.bloomRadius)),
    bloomThreshold: Math.max(0, Math.min(1, params.bloomThreshold)),
  };
}

export function validateTowerTopology(nodes: TowerNodeDef[]): {
  valid: boolean;
  edgeCount: number;
  disconnectedNodes: string[];
} {
  const idSet = new Set(nodes.map((n) => n.id));
  const visited = new Set<string>();
  const adjacency = new Map<string, string[]>();

  for (const node of nodes) {
    adjacency.set(node.id, []);
  }

  let edgeCount = 0;
  for (const node of nodes) {
    for (const target of node.edges) {
      if (!idSet.has(target)) {
        return { valid: false, edgeCount, disconnectedNodes: [target] };
      }
      adjacency.get(node.id)!.push(target);
      adjacency.get(target)!.push(node.id);
      edgeCount += 1;
    }
  }

  if (nodes.length > 0) {
    const queue = [nodes[0].id];
    visited.add(nodes[0].id);
    while (queue.length > 0) {
      const current = queue.shift()!;
      for (const next of adjacency.get(current) ?? []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
  }

  const disconnectedNodes = nodes
    .filter((n) => !visited.has(n.id))
    .map((n) => n.id);

  return {
    valid: disconnectedNodes.length === 0 && nodes.length === 10,
    edgeCount: Math.floor(edgeCount / 2),
    disconnectedNodes,
  };
}
