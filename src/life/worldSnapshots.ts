import { clampWorldControls, getSeasonName } from './lifeEngine.ts';
import type {
  BiomePresetId,
  LifeWorldState,
  SeasonName,
  WorldControls,
} from './lifeTypes.ts';

export const WORLD_SNAPSHOT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_\-]+$/,
  MAX_ID_LENGTH: 128,
  MAX_DISPLAY_NAME_LENGTH: 80,
  MAX_EMAIL_LENGTH: 160,
  MAX_PHOTO_URL_LENGTH: 300,
  MIN_WORLD_NAME_LENGTH: 1,
  MAX_WORLD_NAME_LENGTH: 80,
  MAX_BIOME_LENGTH: 32,
  MAX_SEASON_LENGTH: 32,
  MAX_NOTES_LENGTH: 240,
  MIN_SEED: 1,
  MAX_SEED: 99999,
  BIOMES: [
    'temperate-valley',
    'emerald-savanna',
    'archipelago',
    'alpine-basin',
  ] as const,
  SEASONS: [
    'Spring Bloom',
    'Radiant Summer',
    'Golden Autumn',
    'Still Winter',
  ] as const,
};

export interface SavedWorldControlsSnapshot {
  simSpeed: number;
  sunlight: number;
  rainfall: number;
  gaiaResonance: number;
  mutationRate: number;
  maxPopulation: number;
  paused: boolean;
  timeOfDay: number;
  autoDayNight: boolean;
}

export interface SavedWorldMetricsSnapshot {
  simTime: number;
  harmonyIndex: number;
  biosphereAwareness: number;
  mycelialFlow: number;
  beingCount: number;
  herbivoreCount: number;
  predatorCount: number;
  pollinatorCount: number;
  totalBirths: number;
  totalDeaths: number;
  seasonName: SeasonName;
}

export interface SavedWorldRecord {
  id: string;
  ownerId: string;
  name: string;
  biome: BiomePresetId;
  seed: number;
  notes: string;
  controls: SavedWorldControlsSnapshot;
  metrics: SavedWorldMetricsSnapshot;
  updatedAtMs: number;
}

export function clampString(value: string, maxLen: number): string {
  const trimmed = value.trim();
  return trimmed.length <= maxLen ? trimmed : trimmed.slice(0, maxLen);
}

export function clampRange(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.min(max, Math.max(min, v));
}

export function validateWorldSaveInput(
  name: string,
  notes: string,
): {
  valid: boolean;
  error: string | null;
  sanitizedName: string;
  sanitizedNotes: string;
} {
  const sanitizedName = clampString(
    name,
    WORLD_SNAPSHOT_LIMITS.MAX_WORLD_NAME_LENGTH,
  );
  const sanitizedNotes = clampString(
    notes,
    WORLD_SNAPSHOT_LIMITS.MAX_NOTES_LENGTH,
  );
  if (sanitizedName.length < WORLD_SNAPSHOT_LIMITS.MIN_WORLD_NAME_LENGTH) {
    return {
      valid: false,
      error: 'Enter a world title before saving to your cloud sanctuary.',
      sanitizedName,
      sanitizedNotes,
    };
  }
  return {
    valid: true,
    error: null,
    sanitizedName,
    sanitizedNotes,
  };
}

export function buildWorldPayloadFields(
  ownerId: string,
  name: string,
  notes: string,
  world: LifeWorldState,
): {
  ownerId: string;
  name: string;
  biome: BiomePresetId;
  seed: number;
  notes: string;
  controls: SavedWorldControlsSnapshot;
  metrics: SavedWorldMetricsSnapshot;
} {
  if (
    !WORLD_SNAPSHOT_LIMITS.ID_PATTERN.test(ownerId) ||
    ownerId.length > WORLD_SNAPSHOT_LIMITS.MAX_ID_LENGTH
  ) {
    throw new Error('Invalid authenticated owner identifier.');
  }
  const { valid, error, sanitizedName, sanitizedNotes } = validateWorldSaveInput(
    name,
    notes,
  );
  if (!valid) {
    throw new Error(error ?? 'Invalid world name.');
  }

  const c = clampWorldControls(world.controls);
  let herbivoreCount = 0;
  let predatorCount = 0;
  let pollinatorCount = 0;
  for (const b of world.beings) {
    if (b.species === 'herbivore') herbivoreCount++;
    else if (b.species === 'predator') predatorCount++;
    else pollinatorCount++;
  }

  const clampedSeed = Math.round(
    clampRange(
      c.seed,
      WORLD_SNAPSHOT_LIMITS.MIN_SEED,
      WORLD_SNAPSHOT_LIMITS.MAX_SEED,
    ),
  );
  const seasonName = getSeasonName(world.gaia.seasonPhase);

  return {
    ownerId,
    name: sanitizedName,
    biome: c.biome,
    seed: clampedSeed,
    notes: sanitizedNotes,
    controls: {
      simSpeed: Number(c.simSpeed.toFixed(2)),
      sunlight: Number(c.sunlight.toFixed(2)),
      rainfall: Number(c.rainfall.toFixed(2)),
      gaiaResonance: Number(c.gaiaResonance.toFixed(2)),
      mutationRate: Number(c.mutationRate.toFixed(2)),
      maxPopulation: Math.round(clampRange(c.maxPopulation, 20, 120)),
      paused: Boolean(c.paused),
      timeOfDay: Number(clampRange(c.timeOfDay, 0, 1).toFixed(3)),
      autoDayNight: Boolean(c.autoDayNight),
    },
    metrics: {
      simTime: Math.max(0, Number(world.simTime.toFixed(1))),
      harmonyIndex: Number(
        clampRange(world.gaia.harmonyIndex, 0, 100).toFixed(1),
      ),
      biosphereAwareness: Number(
        clampRange(world.gaia.biosphereAwareness, 0, 100).toFixed(1),
      ),
      mycelialFlow: Number(
        clampRange(world.gaia.mycelialFlow, 0, 100).toFixed(1),
      ),
      beingCount: Math.round(clampRange(world.beings.length, 0, 200)),
      herbivoreCount: Math.round(clampRange(herbivoreCount, 0, 200)),
      predatorCount: Math.round(clampRange(predatorCount, 0, 200)),
      pollinatorCount: Math.round(clampRange(pollinatorCount, 0, 200)),
      totalBirths: Math.max(0, Math.round(world.totalBirths)),
      totalDeaths: Math.max(0, Math.round(world.totalDeaths)),
      seasonName,
    },
  };
}

export function sanitizeIncomingWorldBody(body: unknown): {
  valid: true;
  data: {
    name: string;
    biome: BiomePresetId;
    seed: number;
    notes: string;
    controls: SavedWorldControlsSnapshot;
    metrics: SavedWorldMetricsSnapshot;
  };
} | { valid: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Invalid request body.' };
  }
  const raw = body as Record<string, unknown>;
  const nameRaw = typeof raw.name === 'string' ? raw.name : '';
  const notesRaw = typeof raw.notes === 'string' ? raw.notes : '';
  const check = validateWorldSaveInput(nameRaw, notesRaw);
  if (!check.valid) {
    return { valid: false, error: check.error ?? 'Invalid world title.' };
  }

  const biomeRaw = typeof raw.biome === 'string' ? raw.biome : '';
  if (
    !WORLD_SNAPSHOT_LIMITS.BIOMES.includes(biomeRaw as BiomePresetId)
  ) {
    return { valid: false, error: 'Unsupported biome preset.' };
  }
  const biome = biomeRaw as BiomePresetId;

  const seed = Math.round(
    clampRange(
      Number(raw.seed ?? 42),
      WORLD_SNAPSHOT_LIMITS.MIN_SEED,
      WORLD_SNAPSHOT_LIMITS.MAX_SEED,
    ),
  );

  const cRaw =
    raw.controls && typeof raw.controls === 'object'
      ? (raw.controls as Record<string, unknown>)
      : {};
  const mRaw =
    raw.metrics && typeof raw.metrics === 'object'
      ? (raw.metrics as Record<string, unknown>)
      : {};

  const clampedControls = clampWorldControls({
    biome,
    seed,
    simSpeed: Number(cRaw.simSpeed ?? 1),
    sunlight: Number(cRaw.sunlight ?? 1.05),
    rainfall: Number(cRaw.rainfall ?? 1),
    gaiaResonance: Number(cRaw.gaiaResonance ?? 1.1),
    mutationRate: Number(cRaw.mutationRate ?? 0.12),
    maxPopulation: Number(cRaw.maxPopulation ?? 72),
    paused: Boolean(cRaw.paused ?? false),
    timeOfDay: Number(cRaw.timeOfDay ?? 0.32),
    autoDayNight: Boolean(cRaw.autoDayNight ?? true),
  });

  const seasonRaw =
    typeof mRaw.seasonName === 'string' &&
    WORLD_SNAPSHOT_LIMITS.SEASONS.includes(mRaw.seasonName as SeasonName)
      ? (mRaw.seasonName as SeasonName)
      : 'Spring Bloom';

  return {
    valid: true,
    data: {
      name: check.sanitizedName,
      biome,
      seed,
      notes: check.sanitizedNotes,
      controls: {
        simSpeed: Number(clampedControls.simSpeed.toFixed(2)),
        sunlight: Number(clampedControls.sunlight.toFixed(2)),
        rainfall: Number(clampedControls.rainfall.toFixed(2)),
        gaiaResonance: Number(clampedControls.gaiaResonance.toFixed(2)),
        mutationRate: Number(clampedControls.mutationRate.toFixed(2)),
        maxPopulation: Math.round(clampedControls.maxPopulation),
        paused: Boolean(clampedControls.paused),
        timeOfDay: Number(clampedControls.timeOfDay.toFixed(3)),
        autoDayNight: Boolean(clampedControls.autoDayNight),
      },
      metrics: {
        simTime: Math.max(0, Number(Number(mRaw.simTime ?? 0).toFixed(1))),
        harmonyIndex: Number(
          clampRange(Number(mRaw.harmonyIndex ?? 0), 0, 100).toFixed(1),
        ),
        biosphereAwareness: Number(
          clampRange(Number(mRaw.biosphereAwareness ?? 0), 0, 100).toFixed(1),
        ),
        mycelialFlow: Number(
          clampRange(Number(mRaw.mycelialFlow ?? 0), 0, 100).toFixed(1),
        ),
        beingCount: Math.round(clampRange(Number(mRaw.beingCount ?? 0), 0, 200)),
        herbivoreCount: Math.round(
          clampRange(Number(mRaw.herbivoreCount ?? 0), 0, 200),
        ),
        predatorCount: Math.round(
          clampRange(Number(mRaw.predatorCount ?? 0), 0, 200),
        ),
        pollinatorCount: Math.round(
          clampRange(Number(mRaw.pollinatorCount ?? 0), 0, 200),
        ),
        totalBirths: Math.max(0, Math.round(Number(mRaw.totalBirths ?? 0))),
        totalDeaths: Math.max(0, Math.round(Number(mRaw.totalDeaths ?? 0))),
        seasonName: seasonRaw,
      },
    },
  };
}

export function extractRestoredControls(record: SavedWorldRecord): WorldControls {
  return clampWorldControls({
    biome: record.biome,
    seed: record.seed,
    simSpeed: record.controls.simSpeed,
    sunlight: record.controls.sunlight,
    rainfall: record.controls.rainfall,
    gaiaResonance: record.controls.gaiaResonance,
    mutationRate: record.controls.mutationRate,
    maxPopulation: record.controls.maxPopulation,
    paused: record.controls.paused,
    timeOfDay: record.controls.timeOfDay,
    autoDayNight: record.controls.autoDayNight,
  });
}
