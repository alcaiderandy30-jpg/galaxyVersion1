export type BiomePresetId =
  | 'temperate-valley'
  | 'emerald-savanna'
  | 'archipelago'
  | 'alpine-basin';

export type SpeciesId = 'herbivore' | 'predator' | 'pollinator';

export type BeingState =
  | 'Foraging'
  | 'Seeking Water'
  | 'Fleeing'
  | 'Hunting'
  | 'Resting'
  | 'Reproducing'
  | 'Pollinating'
  | 'Bonding'
  | 'Communing';

export type BeingMood =
  | 'Serene'
  | 'Curious'
  | 'Alert'
  | 'Bonded'
  | 'Awakened';

export type SeasonName =
  | 'Spring Bloom'
  | 'Radiant Summer'
  | 'Golden Autumn'
  | 'Still Winter';

export type ConsciousLinkKind =
  | 'kinship'
  | 'symbiosis'
  | 'warning'
  | 'gaia'
  | 'life';

export interface ConsciousLink {
  fromX: number;
  fromY: number;
  fromZ: number;
  toX: number;
  toY: number;
  toZ: number;
  kind: ConsciousLinkKind;
  strength: number;
}

export interface GaiaState {
  sanctuaryX: number;
  sanctuaryY: number;
  sanctuaryZ: number;
  volcanoX: number;
  volcanoY: number;
  volcanoZ: number;
  volcanoActivity: number;
  eruptionEnergy: number;
  eruptionCount: number;
  nextAutoEruptionTime: number;
  earthBiosphereScaleKm2: number;
  harmonyIndex: number;
  mycelialFlow: number;
  biosphereAwareness: number;
  powerOfLife: number;
  powerFlux: number;
  lastStewardAction: string;
  lastStewardTime: number;
  stewardCooldown: number;
  pulseEnergy: number;
  pulseRadius: number;
  nextAutoPulseTime: number;
  seasonPhase: number;
  links: ConsciousLink[];
}

export interface BiomePreset {
  id: BiomePresetId;
  name: string;
  description: string;
  waterLevel: number;
  terrainScale: number;
  floraRichness: number;
  skyDayHex: string;
  skyNightHex: string;
  groundLowHex: string;
  groundMidHex: string;
  groundHighHex: string;
  waterHex: string;
  foliageHex: string;
}

export interface LivingBeing {
  id: string;
  name: string;
  species: SpeciesId;
  x: number;
  z: number;
  y: number;
  vx: number;
  vz: number;
  heading: number;
  energy: number;
  hydration: number;
  health: number;
  age: number;
  maxAge: number;
  generation: number;
  offspringCount: number;
  speedTrait: number;
  sizeTrait: number;
  state: BeingState;
  mood: BeingMood;
  awareness: number;
  bondPartnerId: string | null;
  memoryText: string;
  reproduceCooldown: number;
  wanderAngle: number;
}

export interface FloraPatch {
  id: string;
  x: number;
  z: number;
  y: number;
  nutrition: number;
  maxNutrition: number;
  kind: 'tree' | 'shrub';
  scale: number;
}

export interface WorldControls {
  biome: BiomePresetId;
  seed: number;
  simSpeed: number;
  sunlight: number;
  rainfall: number;
  gaiaResonance: number;
  mutationRate: number;
  maxPopulation: number;
  paused: boolean;
  timeOfDay: number;
  autoDayNight: boolean;
  autoManage: boolean;
}

export interface WorldEvent {
  id: string;
  time: number;
  kind:
    | 'birth'
    | 'hunt'
    | 'bloom'
    | 'spawn'
    | 'biome'
    | 'gaia'
    | 'steward'
    | 'volcano';
  message: string;
}

export interface PopulationSample {
  time: number;
  herbivores: number;
  predators: number;
  pollinators: number;
  avgFlora: number;
  harmony: number;
  awareness: number;
}

export interface LifeWorldState {
  controls: WorldControls;
  simTime: number;
  beings: LivingBeing[];
  flora: FloraPatch[];
  gaia: GaiaState;
  events: WorldEvent[];
  history: PopulationSample[];
  totalBirths: number;
  totalDeaths: number;
  lastSampleTime: number;
  nextEntitySeq: number;
}
