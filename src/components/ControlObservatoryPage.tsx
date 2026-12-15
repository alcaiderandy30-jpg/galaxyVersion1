import { useMemo, useState } from 'react';
import {
  Activity,
  CloudRain,
  Compass,
  Dices,
  Eye,
  Flame,
  Heart,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from 'lucide-react';
import {
  BIOME_PRESETS,
  VOLCANO_CENTER_X,
  VOLCANO_CENTER_Z,
  getSeasonName,
} from '../life/lifeEngine';
import { User } from 'firebase/auth';
import {
  BiomePresetId,
  LifeWorldState,
  LivingBeing,
  SpeciesId,
  WorldControls,
} from '../life/lifeTypes';
import { SavedWorldRecord } from '../life/cloudWorlds';
import { CloudSanctuaryPanel } from './CloudSanctuaryPanel';

interface ControlObservatoryPageProps {
  world: LifeWorldState;
  selectedBeingId: string | null;
  onSelectBeing: (id: string | null) => void;
  onFocusBeingIn3D: (id: string) => void;
  onUpdateControls: (patch: Partial<WorldControls>) => void;
  onCreateNewWorld: (biome: BiomePresetId, seed: number) => void;
  onSpawnSpecies: (species: SpeciesId, count: number) => void;
  onTriggerRain: () => void;
  onTriggerGaiaPulse: () => void;
  onChannelPowerOfLife: () => void;
  onTriggerEruption: () => void;
  onBoostBeing: (id: string) => void;
  onRemoveBeing: (id: string) => void;
  authReady: boolean;
  user: User | null;
  authBusy: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  savedWorlds: SavedWorldRecord[];
  loadingWorlds: boolean;
  savingWorld: boolean;
  cloudError: string | null;
  activeCloudWorldId: string | null;
  onSaveNewWorld: (name: string, notes: string) => Promise<void>;
  onUpdateActiveWorld: (
    worldId: string,
    name: string,
    notes: string,
  ) => Promise<void>;
  onLoadSavedWorld: (record: SavedWorldRecord) => void;
  onDeleteSavedWorld: (worldId: string) => Promise<void>;
  onRefreshWorlds: () => void;
}

type SpeciesFilter = 'all' | SpeciesId;

function formatClockFromDay(timeOfDay: number): string {
  const totalMinutes = Math.floor(((timeOfDay % 1) + 1) % 1 * 24 * 60);
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function ControlObservatoryPage({
  world,
  selectedBeingId,
  onSelectBeing,
  onFocusBeingIn3D,
  onUpdateControls,
  onCreateNewWorld,
  onSpawnSpecies,
  onTriggerRain,
  onTriggerGaiaPulse,
  onChannelPowerOfLife,
  onTriggerEruption,
  onBoostBeing,
  onRemoveBeing,
  authReady,
  user,
  authBusy,
  authError,
  onSignIn,
  onSignOut,
  savedWorlds,
  loadingWorlds,
  savingWorld,
  cloudError,
  activeCloudWorldId,
  onSaveNewWorld,
  onUpdateActiveWorld,
  onLoadSavedWorld,
  onDeleteSavedWorld,
  onRefreshWorlds,
}: ControlObservatoryPageProps) {
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [draftBiome, setDraftBiome] = useState<BiomePresetId>(world.controls.biome);
  const [draftSeed, setDraftSeed] = useState<number>(world.controls.seed);

  const counts = useMemo(() => {
    let herbivores = 0;
    let predators = 0;
    let pollinators = 0;
    for (const b of world.beings) {
      if (b.species === 'herbivore') herbivores++;
      else if (b.species === 'predator') predators++;
      else pollinators++;
    }
    const avgFlora =
      world.flora.length > 0
        ? world.flora.reduce((acc, f) => acc + f.nutrition, 0) / world.flora.length
        : 0;
    return {
      total: world.beings.length,
      herbivores,
      predators,
      pollinators,
      avgFlora,
    };
  }, [world.beings, world.flora]);

  const filteredBeings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return world.beings.filter((b) => {
      if (speciesFilter !== 'all' && b.species !== speciesFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.state.toLowerCase().includes(q) ||
        b.species.toLowerCase().includes(q)
      );
    });
  }, [world.beings, speciesFilter, searchQuery]);

  const selectedBeing: LivingBeing | null = useMemo(
    () => world.beings.find((b) => b.id === selectedBeingId) ?? null,
    [world.beings, selectedBeingId],
  );

  // Build SVG polyline paths for Population Dynamics Chart
  const chartData = useMemo(() => {
    const samples = world.history;
    const width = 460;
    const height = 160;
    const padX = 28;
    const padY = 14;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;
    const maxPop = Math.max(
      30,
      world.controls.maxPopulation * 0.75,
      ...samples.map((s) => Math.max(s.herbivores, s.predators, s.pollinators)),
    );

    const buildLine = (getter: (s: (typeof samples)[number]) => number) => {
      if (samples.length === 0) return '';
      if (samples.length === 1) {
        const y = padY + innerH - (getter(samples[0]) / maxPop) * innerH;
        return `${padX},${y} ${padX + innerW},${y}`;
      }
      return samples
        .map((s, i) => {
          const x = padX + (i / (samples.length - 1)) * innerW;
          const y = padY + innerH - (getter(s) / maxPop) * innerH;
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(' ');
    };

    return {
      width,
      height,
      padX,
      padY,
      innerW,
      innerH,
      maxPop: Math.round(maxPop),
      herbLine: buildLine((s) => s.herbivores),
      predLine: buildLine((s) => s.predators),
      pollLine: buildLine((s) => s.pollinators),
      floraLine: buildLine((s) => (s.avgFlora / 100) * maxPop),
      harmonyLine: buildLine((s) => (s.harmony / 100) * maxPop),
    };
  }, [world.history, world.controls.maxPopulation]);

  const controls = world.controls;
  const activeBiome = BIOME_PRESETS[controls.biome];
  const seasonName = getSeasonName(world.gaia.seasonPhase);

  return (
    <div className="w-full h-full overflow-y-auto cosmic-scroll bg-[#060911] text-slate-100">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-5 space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800/90 pb-4">
          <div>
            <h1 className="font-display text-2xl font-semibold text-white">
              Biosphere Observatory &amp; World Control
            </h1>
            <p className="text-sm text-slate-400 mt-0.5">
              <span>{activeBiome.name} · Earth Biosphere (510M km²)</span>
              <span aria-hidden="true" className="mx-2">·</span>
              <span>{seasonName}</span>
              <span aria-hidden="true" className="mx-2">·</span>
              <span className="font-mono-tabular">Seed #{controls.seed}</span>
              <span aria-hidden="true" className="mx-2">·</span>
              <span className="font-mono-tabular">
                Elapsed {Math.floor(world.simTime)}s
              </span>
              <span aria-hidden="true" className="mx-2">·</span>
              <span className="font-mono-tabular">
                Clock {formatClockFromDay(controls.timeOfDay)}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onUpdateControls({ paused: !controls.paused })}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer whitespace-nowrap"
            >
              {controls.paused ? (
                <>
                  <Play className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Resume Simulation</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5 text-amber-400" />
                  <span>Pause Simulation</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onTriggerRain}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 border border-sky-500/40 cursor-pointer whitespace-nowrap"
            >
              <CloudRain className="w-3.5 h-3.5" />
              <span>Rain Bloom</span>
            </button>
            <button
              type="button"
              onClick={onTriggerEruption}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-orange-500/20 hover:bg-orange-500/30 text-orange-200 border border-orange-500/45 cursor-pointer whitespace-nowrap"
            >
              <Flame className="w-3.5 h-3.5" />
              <span>Erupt Volcano</span>
            </button>
            <button
              type="button"
              onClick={onChannelPowerOfLife}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-400/50 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Power of Life</span>
            </button>
            <button
              type="button"
              onClick={onTriggerGaiaPulse}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium bg-teal-500/20 hover:bg-teal-500/30 text-teal-200 border border-teal-500/40 cursor-pointer whitespace-nowrap"
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Gaia Pulse</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onUpdateControls({ autoManage: !controls.autoManage })
              }
              aria-pressed={controls.autoManage}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border cursor-pointer whitespace-nowrap ${
                controls.autoManage
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>
                {controls.autoManage ? 'Auto-Manage: On' : 'Auto-Manage: Off'}
              </span>
            </button>
          </div>
        </div>

        {/* Main Split Layout: Left Observatory ("See") + Right Control Deck ("Control") */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT ZONE: SEE (Metrics, Radar Map, Population Chart, Registry, Events) */}
          <div className="xl:col-span-8 space-y-6">
            {/* 4-Column KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Total Living Beings</div>
                <div
                  data-testid="kpi-total-beings"
                  className="text-2xl font-semibold font-mono-tabular text-white mt-1"
                >
                  {counts.total}
                  <span className="text-xs font-normal text-slate-400 ml-1.5">
                    / {controls.maxPopulation}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 font-mono-tabular mt-1">
                  +{world.totalBirths} births · {world.totalDeaths} deaths
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Herbivores</div>
                <div className="text-2xl font-semibold font-mono-tabular text-emerald-400 mt-1">
                  {counts.herbivores}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Grazers &amp; Foragers
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Predators</div>
                <div className="text-2xl font-semibold font-mono-tabular text-rose-400 mt-1">
                  {counts.predators}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Territorial Stalkers
                </div>
              </div>

              <div className="p-4 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Pollinators &amp; Flora</div>
                <div className="text-2xl font-semibold font-mono-tabular text-sky-400 mt-1">
                  {counts.pollinators}
                  <span className="text-xs font-normal text-slate-400 ml-2">
                    {Math.round(counts.avgFlora)}% flora
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Canopy &amp; Bloom Health
                </div>
              </div>
            </div>

            {/* Earth Consciousness, Power of Life & Mount Ignis Volcano Metrics Row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
              <div className="p-3.5 rounded-xl bg-[#0b101d] border border-amber-500/30">
                <div className="text-xs text-slate-400">Power of Life</div>
                <div
                  data-testid="kpi-power-of-life"
                  className="text-xl font-semibold font-mono-tabular text-amber-300 mt-1"
                >
                  {Math.round(world.gaia.powerOfLife)}%
                  <span className="text-[11px] font-normal text-emerald-300 ml-1.5">
                    {world.gaia.powerFlux >= 0 ? '+' : ''}
                    {world.gaia.powerFlux.toFixed(1)}/s
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                  {controls.autoManage
                    ? world.gaia.lastStewardAction
                    : 'Manual stewardship'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b101d] border border-orange-500/30">
                <div className="text-xs text-slate-400">Mount Ignis Volcano</div>
                <div
                  data-testid="kpi-volcano-activity"
                  className="text-xl font-semibold font-mono-tabular text-orange-300 mt-1"
                >
                  {Math.round(world.gaia.volcanoActivity)}%
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
                  {world.gaia.eruptionCount} eruptions logged
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Gaia Harmony</div>
                <div
                  data-testid="kpi-gaia-harmony"
                  className="text-xl font-semibold font-mono-tabular text-teal-300 mt-1"
                >
                  {Math.round(world.gaia.harmonyIndex)}%
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Twin-Island Equilibrium
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Biosphere Awareness</div>
                <div className="text-xl font-semibold font-mono-tabular text-violet-300 mt-1">
                  {Math.round(world.gaia.biosphereAwareness)}%
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Collective Consciousness
                </div>
              </div>

              <div className="col-span-2 sm:col-span-1 p-3.5 rounded-xl bg-[#0b101d] border border-slate-800">
                <div className="text-xs text-slate-400">Mycelial &amp; Links</div>
                <div className="text-xl font-semibold font-mono-tabular text-emerald-300 mt-1">
                  {Math.round(world.gaia.mycelialFlow)}%
                  <span className="text-[11px] font-normal text-slate-400 ml-1.5">
                    · {world.gaia.links.length}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Root Web &amp; Mind-Links
                </div>
              </div>
            </div>

            {/* Visual Radar + Population Dynamics Chart */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Live 2D Biosphere Radar Map (Gaia Island + Mount Ignis Volcano) */}
              <section
                aria-labelledby="radar-heading"
                className="p-4 rounded-xl bg-[#0b101d] border border-slate-800"
              >
                <div className="flex items-center justify-between gap-2 mb-3">
                  <div>
                    <h2
                      id="radar-heading"
                      className="text-sm font-semibold text-white"
                    >
                      Live Dual-Island Radar
                    </h2>
                    <p className="text-xs text-slate-400">
                      Gaia Island &amp; Mount Ignis Volcanic Island · Click a being
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 text-[11px] text-slate-300">
                    <span>▲ Herb</span>
                    <span className="text-rose-300">◆ Pred</span>
                    <span className="text-sky-300">● Poll</span>
                  </div>
                </div>

                <div className="flex justify-center">
                  <svg
                    viewBox="-52 -56 176 112"
                    className="w-full max-w-[380px] aspect-[176/112] rounded-lg bg-[#070b14] border border-slate-800/80"
                    role="img"
                    aria-label="Top-down radar map of Gaia Island, Mount Ignis Volcanic Island, living beings, and flora groves"
                  >
                    {/* Natural Basalt Land Bridge */}
                    <line
                      x1="33"
                      y1="-6"
                      x2="51"
                      y2="-11"
                      stroke="#3f3f46"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />

                    {/* Gaia Island & central water basin */}
                    <circle
                      cx="0"
                      cy="0"
                      r="39"
                      fill="#12211d"
                      stroke="#1e3a34"
                      strokeWidth="0.7"
                    />
                    <circle
                      cx="0"
                      cy="0"
                      r="10"
                      fill="#0e3a52"
                      stroke="#1d7594"
                      strokeWidth="0.5"
                      opacity="0.85"
                    />

                    {/* Mount Ignis Volcanic Island & active caldera */}
                    <circle
                      cx={VOLCANO_CENTER_X}
                      cy={VOLCANO_CENTER_Z}
                      r="28"
                      fill="#192320"
                      stroke="#52525b"
                      strokeWidth="0.7"
                    />
                    <circle
                      cx={VOLCANO_CENTER_X}
                      cy={VOLCANO_CENTER_Z}
                      r="13.5"
                      fill="#27272a"
                      stroke="#52525b"
                      strokeWidth="0.5"
                    />
                    {world.gaia.eruptionEnergy > 0.12 && (
                      <circle
                        cx={VOLCANO_CENTER_X}
                        cy={VOLCANO_CENTER_Z}
                        r={5 + world.gaia.eruptionEnergy * 18}
                        fill="none"
                        stroke="#fb923c"
                        strokeWidth="0.7"
                        opacity={Math.min(0.85, world.gaia.eruptionEnergy * 0.7)}
                      />
                    )}
                    <circle
                      cx={VOLCANO_CENTER_X}
                      cy={VOLCANO_CENTER_Z}
                      r="4.2"
                      fill="#f97316"
                      stroke="#fbbf24"
                      strokeWidth="0.6"
                    />

                    <line
                      x1="-48"
                      y1="0"
                      x2="118"
                      y2="0"
                      stroke="#1e293b"
                      strokeWidth="0.35"
                    />
                    <line
                      x1="0"
                      y1="-50"
                      x2="0"
                      y2="50"
                      stroke="#1e293b"
                      strokeWidth="0.35"
                    />

                    {/* Flora groves */}
                    {world.flora.map((f) => (
                      <circle
                        key={f.id}
                        cx={f.x}
                        cy={f.z}
                        r={f.kind === 'tree' ? 1.05 : 0.45 + (f.nutrition / 100) * 0.55}
                        fill={f.kind === 'tree' ? '#15803d' : '#4ade80'}
                        opacity={f.kind === 'tree' ? 0.55 : 0.72}
                      />
                    ))}

                    {/* Earth Consciousness Mind-Links */}
                    {world.gaia.links.map((lk, idx) => (
                      <line
                        key={`lnk-${idx}`}
                        x1={lk.fromX}
                        y1={lk.fromZ}
                        x2={lk.toX}
                        y2={lk.toZ}
                        stroke={
                          lk.kind === 'life'
                            ? '#fde047'
                            : lk.kind === 'warning'
                              ? '#fbbf24'
                              : lk.kind === 'symbiosis'
                                ? '#38bdf8'
                                : lk.kind === 'gaia'
                                  ? '#a78bfa'
                                  : '#34d399'
                        }
                        strokeWidth={lk.kind === 'life' ? '0.65' : '0.45'}
                        opacity={lk.kind === 'life' ? '0.85' : '0.65'}
                      />
                    ))}

                    {/* Heart of Gaia Sanctuary & Pulse Wave */}
                    {world.gaia.pulseEnergy > 0.05 && (
                      <circle
                        cx={world.gaia.sanctuaryX}
                        cy={world.gaia.sanctuaryZ}
                        r={Math.min(48, world.gaia.pulseRadius)}
                        fill="none"
                        stroke="#5eead4"
                        strokeWidth="0.6"
                        opacity={Math.min(0.85, world.gaia.pulseEnergy)}
                      />
                    )}
                    <g
                      transform={`translate(${world.gaia.sanctuaryX.toFixed(2)}, ${world.gaia.sanctuaryZ.toFixed(2)})`}
                    >
                      <circle
                        r="3.2"
                        fill="#2dd4bf"
                        opacity="0.2"
                      />
                      <polygon
                        points="0,-2.4 2.1,0 0,2.4 -2.1,0"
                        fill="#5eead4"
                        stroke="#042f2e"
                        strokeWidth="0.4"
                      />
                    </g>

                    {/* Living Beings */}
                    {world.beings.map((b) => {
                      const isSel = b.id === selectedBeingId;
                      if (b.species === 'herbivore') {
                        return (
                          <g
                            key={b.id}
                            transform={`translate(${b.x.toFixed(2)}, ${b.z.toFixed(2)})`}
                            onClick={() => onSelectBeing(b.id)}
                            className="cursor-pointer"
                          >
                            {isSel && (
                              <circle r="3.4" fill="none" stroke="#38bdf8" strokeWidth="0.6" />
                            )}
                            <polygon
                              points="0,-1.8 1.5,1.4 -1.5,1.4"
                              fill="#34d399"
                              stroke="#052e16"
                              strokeWidth="0.3"
                            />
                          </g>
                        );
                      }
                      if (b.species === 'predator') {
                        return (
                          <g
                            key={b.id}
                            transform={`translate(${b.x.toFixed(2)}, ${b.z.toFixed(2)})`}
                            onClick={() => onSelectBeing(b.id)}
                            className="cursor-pointer"
                          >
                            {isSel && (
                              <circle r="3.4" fill="none" stroke="#38bdf8" strokeWidth="0.6" />
                            )}
                            <polygon
                              points="0,-2 1.7,0 0,2 -1.7,0"
                              fill="#fb7185"
                              stroke="#4c0519"
                              strokeWidth="0.3"
                            />
                          </g>
                        );
                      }
                      return (
                        <g
                          key={b.id}
                          transform={`translate(${b.x.toFixed(2)}, ${b.z.toFixed(2)})`}
                          onClick={() => onSelectBeing(b.id)}
                          className="cursor-pointer"
                        >
                          {isSel && (
                            <circle r="3.2" fill="none" stroke="#38bdf8" strokeWidth="0.6" />
                          )}
                          <circle r="1.2" fill="#38bdf8" />
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {selectedBeing && (
                  <div className="mt-3 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-white">
                        {selectedBeing.name}
                      </span>
                      <span className="text-slate-400 ml-2">
                        {selectedBeing.mood} · {selectedBeing.state} · Aware {Math.round(selectedBeing.awareness)}%
                      </span>
                      <div className="text-[11px] text-slate-400 truncate mt-0.5">
                        {selectedBeing.memoryText}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onBoostBeing(selectedBeing.id)}
                        className="px-2.5 py-1 rounded bg-emerald-600/20 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-600/30 cursor-pointer"
                      >
                        Nourish
                      </button>
                      <button
                        type="button"
                        onClick={() => onFocusBeingIn3D(selectedBeing.id)}
                        className="px-2.5 py-1 rounded bg-sky-500 text-slate-950 font-medium hover:bg-sky-400 cursor-pointer"
                      >
                        View in 3D
                      </button>
                    </div>
                  </div>
                )}
              </section>

              {/* Population & Flora Dynamics SVG Time-Series Chart */}
              <section
                aria-labelledby="chart-heading"
                className="p-4 rounded-xl bg-[#0b101d] border border-slate-800 flex flex-col justify-between"
              >
                <div>
                  <h2 id="chart-heading" className="text-sm font-semibold text-white">
                    Population &amp; Flora Dynamics
                  </h2>
                  <p className="text-xs text-slate-400">
                    Real-time ecosystem balance across trophic levels
                  </p>
                </div>

                <div className="my-3">
                  <svg
                    viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                    className="w-full h-44 bg-[#070b14] rounded-lg border border-slate-800/80"
                    role="img"
                    aria-label="Population history line chart"
                  >
                    {[0, 0.25, 0.5, 0.75, 1].map((frac, idx) => {
                      const y = chartData.padY + chartData.innerH * (1 - frac);
                      const labelVal = Math.round(chartData.maxPop * frac);
                      return (
                        <g key={idx}>
                          <line
                            x1={chartData.padX}
                            y1={y}
                            x2={chartData.padX + chartData.innerW}
                            y2={y}
                            stroke="#1e293b"
                            strokeWidth="1"
                          />
                          <text
                            x={chartData.padX - 6}
                            y={y + 3}
                            textAnchor="end"
                            fill="#64748b"
                            fontSize="9"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {labelVal}
                          </text>
                        </g>
                      );
                    })}

                    <polyline
                      fill="none"
                      stroke="#22c55e"
                      strokeDasharray="4 3"
                      strokeWidth="1.5"
                      points={chartData.floraLine}
                      opacity="0.65"
                    />
                    <polyline
                      fill="none"
                      stroke="#34d399"
                      strokeWidth="2.2"
                      points={chartData.herbLine}
                    />
                    <polyline
                      fill="none"
                      stroke="#fb7185"
                      strokeWidth="2.2"
                      points={chartData.predLine}
                    />
                    <polyline
                      fill="none"
                      stroke="#a78bfa"
                      strokeWidth="1.8"
                      points={chartData.harmonyLine}
                      opacity="0.85"
                    />
                    <polyline
                      fill="none"
                      stroke="#38bdf8"
                      strokeWidth="2"
                      points={chartData.pollLine}
                    />
                  </svg>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-300">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-emerald-400 inline-block" />
                    Herbivores
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-rose-400 inline-block" />
                    Predators
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-sky-400 inline-block" />
                    Pollinators
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 bg-violet-400 inline-block" />
                    Gaia Harmony
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3 h-0.5 border-t border-dashed border-green-500 inline-block" />
                    Flora Vitality
                  </span>
                </div>
              </section>
            </div>

            {/* Living Beings Registry Table */}
            <section
              aria-labelledby="registry-heading"
              className="p-4 rounded-xl bg-[#0b101d] border border-slate-800"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 id="registry-heading" className="text-sm font-semibold text-white">
                    Living Beings Registry
                  </h2>
                  <p className="text-xs text-slate-400">
                    Inspect, nourish, focus in 3D, or release individual creatures
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900 border border-slate-800">
                    {(
                      [
                        ['all', 'All'],
                        ['herbivore', 'Herbivores'],
                        ['predator', 'Predators'],
                        ['pollinator', 'Pollinators'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSpeciesFilter(val)}
                        className={`px-2.5 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                          speciesFilter === val
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter name or state..."
                      aria-label="Filter living beings by name or state"
                      className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>
              </div>

              {filteredBeings.length === 0 ? (
                <div className="py-10 text-center border border-dashed border-slate-800 rounded-lg">
                  <p className="text-sm text-slate-400">
                    No living beings match the current filter.
                  </p>
                  {speciesFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => onSpawnSpecies(speciesFilter, 3)}
                      className="mt-3 px-3.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-600/25 border border-emerald-500/40 text-emerald-200 hover:bg-emerald-600/35 cursor-pointer"
                    >
                      Introduce 3 {speciesFilter}s
                    </button>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto max-h-72 overflow-y-auto cosmic-scroll">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-[#0b101d] text-slate-400 border-b border-slate-800">
                      <tr>
                        <th className="py-2 pr-3 font-medium">Name</th>
                        <th className="py-2 px-3 font-medium">Species</th>
                        <th className="py-2 px-3 font-medium">State &amp; Mood</th>
                        <th className="py-2 px-3 font-medium text-right">Aware</th>
                        <th className="py-2 px-3 font-medium text-right">Energy</th>
                        <th className="py-2 px-3 font-medium text-right">Hydration</th>
                        <th className="py-2 px-3 font-medium text-right">Gen / Age</th>
                        <th className="py-2 pl-3 font-medium text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredBeings.slice(0, 40).map((b) => (
                        <tr
                          key={b.id}
                          className={`hover:bg-slate-800/40 transition-colors ${
                            b.id === selectedBeingId ? 'bg-sky-950/35' : ''
                          }`}
                        >
                          <td className="py-2 pr-3 font-medium text-slate-100 whitespace-nowrap">
                            {b.name}
                          </td>
                          <td className="py-2 px-3 capitalize text-slate-300 whitespace-nowrap">
                            {b.species}
                          </td>
                          <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                            {b.state} · <span className="text-slate-400">{b.mood}</span>
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-teal-300">
                            {Math.round(b.awareness)}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-slate-200">
                            {Math.round(b.energy)}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-slate-200">
                            {Math.round(b.hydration)}%
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-slate-400 whitespace-nowrap">
                            G{b.generation} · {Math.round(b.age)}s
                          </td>
                          <td className="py-2 pl-3 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onBoostBeing(b.id)}
                                aria-label={`Nourish ${b.name}`}
                                title="Nourish to full energy"
                                className="p-1.5 rounded hover:bg-emerald-500/20 text-emerald-400 cursor-pointer"
                              >
                                <Heart className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onFocusBeingIn3D(b.id)}
                                aria-label={`View ${b.name} in 3D`}
                                title="Inspect in 3D world"
                                className="p-1.5 rounded hover:bg-sky-500/20 text-sky-400 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveBeing(b.id)}
                                aria-label={`Release ${b.name}`}
                                title="Release from biosphere"
                                className="p-1.5 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Recent World Events */}
            <section
              aria-labelledby="events-heading"
              className="p-4 rounded-xl bg-[#0b101d] border border-slate-800"
            >
              <h2 id="events-heading" className="text-sm font-semibold text-white mb-2.5">
                Recent Ecosystem Events
              </h2>
              <div className="space-y-1.5 max-h-40 overflow-y-auto cosmic-scroll">
                {world.events.slice(0, 10).map((evt) => (
                  <div
                    key={evt.id}
                    className="flex items-baseline justify-between gap-3 text-xs py-1 border-b border-slate-800/50 last:border-b-0"
                  >
                    <span className="text-slate-300">{evt.message}</span>
                    <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                      T+{Math.floor(evt.time)}s
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* RIGHT ZONE: CONTROL DECK (Cloud Sync, Create World, Environment, Species) */}
          <div className="xl:col-span-4 space-y-5">
            <CloudSanctuaryPanel
              authReady={authReady}
              user={user}
              authBusy={authBusy}
              authError={authError}
              onSignIn={onSignIn}
              onSignOut={onSignOut}
              savedWorlds={savedWorlds}
              loadingWorlds={loadingWorlds}
              savingWorld={savingWorld}
              cloudError={cloudError}
              activeCloudWorldId={activeCloudWorldId}
              currentBiome={controls.biome}
              currentSeed={controls.seed}
              onSaveNewWorld={onSaveNewWorld}
              onUpdateActiveWorld={onUpdateActiveWorld}
              onLoadSavedWorld={onLoadSavedWorld}
              onDeleteSavedWorld={onDeleteSavedWorld}
              onRefreshWorlds={onRefreshWorlds}
            />

            {/* 1. World Creation & Biome Generator */}
            <section
              aria-labelledby="create-world-heading"
              className="p-4 rounded-xl bg-[#0b101d] border border-slate-800 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <Compass className="w-4 h-4 text-emerald-400" />
                <h2 id="create-world-heading" className="text-sm font-semibold text-white">
                  Create &amp; Configure World
                </h2>
              </div>

              <div className="space-y-2">
                <label className="block text-xs text-slate-300">Biome Preset</label>
                <div className="grid grid-cols-1 gap-1.5">
                  {(Object.keys(BIOME_PRESETS) as BiomePresetId[]).map((id) => {
                    const b = BIOME_PRESETS[id];
                    const selected = draftBiome === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setDraftBiome(id)}
                        aria-pressed={selected}
                        className={`text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                          selected
                            ? 'bg-slate-800 border-emerald-400/70 text-white'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800/50'
                        }`}
                      >
                        <div className="text-xs font-medium">{b.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {b.description}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="world-seed-input"
                  className="block text-xs text-slate-300 mb-1.5"
                >
                  Terrain Seed
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="world-seed-input"
                    type="number"
                    min={1}
                    max={99999}
                    value={draftSeed}
                    onChange={(e) => setDraftSeed(Number(e.target.value) || 1)}
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs font-mono-tabular text-white focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={() => setDraftSeed(Math.floor(1 + Math.random() * 9999))}
                    aria-label="Randomize world seed"
                    className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 cursor-pointer"
                  >
                    <Dices className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onCreateNewWorld(draftBiome, draftSeed)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Create New World</span>
              </button>
            </section>

            {/* 2. Climate & Time Controls */}
            <section
              aria-labelledby="climate-heading"
              className="p-4 rounded-xl bg-[#0b101d] border border-slate-800 space-y-4"
              style={{ '--slider-accent': '#38bdf8' } as React.CSSProperties}
            >
              <div className="flex items-center gap-2">
                <Sun className="w-4 h-4 text-amber-400" />
                <h2 id="climate-heading" className="text-sm font-semibold text-white">
                  Environment &amp; Time
                </h2>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="obs-sim-speed" className="text-slate-300">
                    Simulation Speed
                  </label>
                  <span className="font-mono-tabular text-slate-100">
                    {controls.simSpeed.toFixed(1)}×
                  </span>
                </div>
                <input
                  id="obs-sim-speed"
                  type="range"
                  min={0}
                  max={4}
                  step={0.1}
                  value={controls.simSpeed}
                  onChange={(e) =>
                    onUpdateControls({ simSpeed: parseFloat(e.target.value) })
                  }
                  className="cosmic-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="obs-sunlight" className="text-slate-300">
                    Sunlight Intensity
                  </label>
                  <span className="font-mono-tabular text-slate-100">
                    {controls.sunlight.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="obs-sunlight"
                  type="range"
                  min={0.2}
                  max={2}
                  step={0.05}
                  value={controls.sunlight}
                  onChange={(e) =>
                    onUpdateControls({ sunlight: parseFloat(e.target.value) })
                  }
                  className="cosmic-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="obs-rainfall" className="text-slate-300">
                    Rainfall &amp; Moisture
                  </label>
                  <span className="font-mono-tabular text-slate-100">
                    {controls.rainfall.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="obs-rainfall"
                  type="range"
                  min={0.1}
                  max={2}
                  step={0.05}
                  value={controls.rainfall}
                  onChange={(e) =>
                    onUpdateControls({ rainfall: parseFloat(e.target.value) })
                  }
                  className="cosmic-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="obs-gaia-resonance" className="text-slate-300">
                    Gaia Resonance
                  </label>
                  <span className="font-mono-tabular text-slate-100">
                    {controls.gaiaResonance.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="obs-gaia-resonance"
                  type="range"
                  min={0.2}
                  max={2}
                  step={0.05}
                  value={controls.gaiaResonance}
                  onChange={(e) =>
                    onUpdateControls({ gaiaResonance: parseFloat(e.target.value) })
                  }
                  className="cosmic-slider"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <label htmlFor="obs-timeofday" className="text-slate-300">
                    Time of Day
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-tabular text-slate-100">
                      {formatClockFromDay(controls.timeOfDay)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateControls({ autoDayNight: !controls.autoDayNight })
                      }
                      className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                        controls.autoDayNight
                          ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                          : 'bg-slate-900 border-slate-700 text-slate-400'
                      }`}
                    >
                      {controls.autoDayNight ? 'Auto' : 'Manual'}
                    </button>
                  </div>
                </div>
                <input
                  id="obs-timeofday"
                  type="range"
                  min={0}
                  max={0.99}
                  step={0.01}
                  value={controls.timeOfDay}
                  onChange={(e) =>
                    onUpdateControls({
                      timeOfDay: parseFloat(e.target.value),
                      autoDayNight: false,
                    })
                  }
                  className="cosmic-slider"
                />
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200">
                    Autonomous Island Management
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Protects all 3 species, flora &amp; springs with Power of Life
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateControls({ autoManage: !controls.autoManage })
                  }
                  aria-pressed={controls.autoManage}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer shrink-0 ${
                    controls.autoManage
                      ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-slate-900 border-slate-700 text-slate-400'
                  }`}
                >
                  {controls.autoManage ? 'Active' : 'Paused'}
                </button>
              </div>
            </section>

            {/* 3. Species Spawner & Genetics */}
            <section
              aria-labelledby="species-control-heading"
              className="p-4 rounded-xl bg-[#0b101d] border border-slate-800 space-y-4"
              style={{ '--slider-accent': '#10b981' } as React.CSSProperties}
            >
              <h2 id="species-control-heading" className="text-sm font-semibold text-white">
                Species &amp; Genetics
              </h2>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => onSpawnSpecies('herbivore', 5)}
                  className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-500/40 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>5 Herbivores</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnSpecies('predator', 2)}
                  className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-medium bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-500/40 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>2 Predators</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSpawnSpecies('pollinator', 4)}
                  className="flex items-center justify-center gap-1 px-2 py-2 rounded-lg text-xs font-medium bg-sky-600/20 hover:bg-sky-600/30 text-sky-200 border border-sky-500/40 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>4 Pollinators</span>
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="obs-max-pop" className="text-slate-300">
                    Carrying Capacity
                  </label>
                  <span className="font-mono-tabular text-slate-100">
                    {controls.maxPopulation} beings
                  </span>
                </div>
                <input
                  id="obs-max-pop"
                  type="range"
                  min={20}
                  max={120}
                  step={2}
                  value={controls.maxPopulation}
                  onChange={(e) =>
                    onUpdateControls({ maxPopulation: parseInt(e.target.value, 10) })
                  }
                  className="cosmic-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="obs-mutation" className="text-slate-300">
                    Genetic Mutation Rate
                  </label>
                  <span className="font-mono-tabular text-slate-100">
                    {Math.round(controls.mutationRate * 100)}%
                  </span>
                </div>
                <input
                  id="obs-mutation"
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.02}
                  value={controls.mutationRate}
                  onChange={(e) =>
                    onUpdateControls({ mutationRate: parseFloat(e.target.value) })
                  }
                  className="cosmic-slider"
                />
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
