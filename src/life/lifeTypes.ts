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
  | 'Pollinating';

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
  mutationRate: number;
  maxPopulation: number;
  paused: boolean;
  timeOfDay: number;
  autoDayNight: boolean;
}

export interface WorldEvent {
  id: string;
  time: number;
  kind: 'birth' | 'hunt' | 'bloom' | 'spawn' | 'biome';
  message: string;
}

export interface PopulationSample {
  time: number;
  herbivores: number;
  predators: number;
  pollinators: number;
  avgFlora: number;
}

export interface LifeWorldState {
  controls: WorldControls;
  simTime: number;
  beings: LivingBeing[];
  flora: FloraPatch[];
  events: WorldEvent[];
  history: PopulationSample[];
  totalBirths: number;
  totalDeaths: number;
  lastSampleTime: number;
  nextEntitySeq: number;
}
