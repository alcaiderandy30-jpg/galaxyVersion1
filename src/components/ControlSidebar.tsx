import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  Orbit,
  Palette,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  CLUSTER_PRESETS,
  COLOR_PALETTES,
  ClusterId,
  ColorPaletteId,
  SimulationParams,
} from '../simulation/cosmicConfig';

interface ControlSidebarProps {
  open: boolean;
  onToggleOpen: () => void;
  params: SimulationParams;
  activeCluster: ClusterId;
  onSelectCluster: (id: ClusterId) => void;
  onResetView: () => void;
  onUpdateParams: (patch: Partial<SimulationParams>) => void;
  onResetDefaults: () => void;
}

export function ControlSidebar({
  open,
  onToggleOpen,
  params,
  activeCluster,
  onSelectCluster,
  onResetView,
  onUpdateParams,
  onResetDefaults,
}: ControlSidebarProps) {
  const activePalette = COLOR_PALETTES[params.paletteId];

  return (
    <>
      {/* Top-Left Sidebar Toggle when collapsed */}
      {!open && (
        <div className="fixed top-15 left-3 sm:top-16 sm:left-4 z-30">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={open}
            aria-label="Open simulation controls"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#090d18]/95 border border-slate-700/70 text-slate-100 text-xs font-medium hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-sky-400" />
            <span>Controls</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
          </button>
        </div>
      )}

      {/* Collapsible Left Control Sidebar */}
      <aside
        aria-label="Galaxy simulation controls"
        className={`fixed top-12 left-0 bottom-0 z-20 w-[312px] max-w-[86vw] bg-[#080c16]/95 border-r border-slate-800/90 flex flex-col transition-transform duration-200 ease-out ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ '--slider-accent': activePalette.accentHex } as React.CSSProperties}
      >
        {/* Sidebar Header */}
        <div className="px-4 py-3.5 border-b border-slate-800/90 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h1 className="font-display text-base font-semibold tracking-wide text-slate-100 truncate">
              Aetherion Cosmos
            </h1>
            <p className="text-[11px] text-slate-400 truncate">
              Tower of Life · Galaxy &amp; Orbits
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={open}
            aria-label="Collapse sidebar"
            className="p-2 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>

        {/* Playback & Camera Quick Bar */}
        <div className="px-4 py-2.5 border-b border-slate-800/70 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateParams({ paused: !params.paused })}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-slate-800/85 hover:bg-slate-700/85 text-slate-100 border border-slate-700/70 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {params.paused ? (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-400" />
                <span>Pause</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onResetView}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-md text-xs font-medium bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-400" />
            <span>Reset View</span>
          </button>
        </div>

        {/* Scrollable Control Sections */}
        <div className="flex-1 overflow-y-auto cosmic-scroll px-4 py-4 space-y-5">
          {/* 1. Universe Cluster Navigation */}
          <section aria-labelledby="section-clusters">
            <div className="flex items-center justify-between mb-2">
              <h2
                id="section-clusters"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
              >
                <Compass className="w-3.5 h-3.5 text-sky-400" />
                <span>Universe Clusters</span>
              </h2>
              <span className="text-[11px] text-slate-500">5 Regions</span>
            </div>
            <div className="space-y-1.5">
              {CLUSTER_PRESETS.map((cluster) => {
                const isActive = activeCluster === cluster.id;
                return (
                  <button
                    key={cluster.id}
                    type="button"
                    onClick={() => onSelectCluster(cluster.id)}
                    aria-pressed={isActive}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-slate-800/90 border-sky-400/60 text-white'
                        : 'bg-slate-900/50 border-slate-800/80 text-slate-300 hover:bg-slate-800/50 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium whitespace-nowrap truncate">
                        {cluster.name}
                      </span>
                      <span className="text-[10px] font-mono-tabular text-slate-400 whitespace-nowrap shrink-0">
                        {cluster.distanceLy}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                      {cluster.sector}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-800/80" />

          {/* 2. Particle & Orbital Speed Controls */}
          <section aria-labelledby="section-dynamics" className="space-y-3.5">
            <h2
              id="section-dynamics"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
            >
              <Orbit className="w-3.5 h-3.5 text-sky-400" />
              <span>Energy &amp; Orbit Speed</span>
            </h2>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="slider-particle-speed" className="text-slate-300">
                  Particle Swirl Speed
                </label>
                <span className="font-mono-tabular text-slate-200">
                  {params.particleSpeed.toFixed(2)}×
                </span>
              </div>
              <input
                id="slider-particle-speed"
                type="range"
                min={0}
                max={3}
                step={0.05}
                value={params.particleSpeed}
                onChange={(e) =>
                  onUpdateParams({ particleSpeed: parseFloat(e.target.value) })
                }
                className="cosmic-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="slider-orbit-speed" className="text-slate-300">
                  Planetary Orbit Speed
                </label>
                <span className="font-mono-tabular text-slate-200">
                  {params.orbitSpeed.toFixed(2)}×
                </span>
              </div>
              <input
                id="slider-orbit-speed"
                type="range"
                min={0}
                max={3}
                step={0.05}
                value={params.orbitSpeed}
                onChange={(e) =>
                  onUpdateParams({ orbitSpeed: parseFloat(e.target.value) })
                }
                className="cosmic-slider"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="slider-particle-scale" className="text-slate-300">
                  Particle Luminance Size
                </label>
                <span className="font-mono-tabular text-slate-200">
                  {params.particleScale.toFixed(2)}×
                </span>
              </div>
              <input
                id="slider-particle-scale"
                type="range"
                min={0.4}
                max={2.2}
                step={0.05}
                value={params.particleScale}
                onChange={(e) =>
                  onUpdateParams({ particleScale: parseFloat(e.target.value) })
                }
                className="cosmic-slider"
              />
            </div>
          </section>

          <hr className="border-slate-800/80" />

          {/* 3. Cosmic Color Palettes */}
          <section aria-labelledby="section-palettes" className="space-y-2.5">
            <h2
              id="section-palettes"
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
            >
              <Palette className="w-3.5 h-3.5 text-sky-400" />
              <span>Color Palettes</span>
            </h2>
            <div className="grid grid-cols-1 gap-1.5">
              {(Object.keys(COLOR_PALETTES) as ColorPaletteId[]).map((id) => {
                const pal = COLOR_PALETTES[id];
                const selected = params.paletteId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdateParams({ paletteId: id })}
                    aria-pressed={selected}
                    className={`flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-800/90 border-slate-400/70 text-white'
                        : 'bg-slate-900/50 border-slate-800/80 text-slate-300 hover:bg-slate-800/45'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate">
                        {pal.name}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {pal.subtitle}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
                      {pal.swatches.map((hex, i) => (
                        <span
                          key={i}
                          className="w-3 h-3 rounded-sm border border-white/20"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <hr className="border-slate-800/80" />

          {/* 4. Bloom Post-Processing */}
          <section aria-labelledby="section-bloom" className="space-y-3">
            <div className="flex items-center justify-between">
              <h2
                id="section-bloom"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>Bloom Glow</span>
              </h2>
              <button
                type="button"
                role="switch"
                aria-checked={params.bloomEnabled}
                onClick={() =>
                  onUpdateParams({ bloomEnabled: !params.bloomEnabled })
                }
                className={`px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  params.bloomEnabled
                    ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {params.bloomEnabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="slider-bloom-strength" className="text-slate-300">
                  Glow Intensity
                </label>
                <span className="font-mono-tabular text-slate-200">
                  {params.bloomStrength.toFixed(2)}
                </span>
              </div>
              <input
                id="slider-bloom-strength"
                type="range"
                min={0}
                max={3}
                step={0.05}
                value={params.bloomStrength}
                disabled={!params.bloomEnabled}
                onChange={(e) =>
                  onUpdateParams({ bloomStrength: parseFloat(e.target.value) })
                }
                className="cosmic-slider disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="slider-bloom-radius" className="text-slate-300">
                  Glow Spread Radius
                </label>
                <span className="font-mono-tabular text-slate-200">
                  {params.bloomRadius.toFixed(2)}
                </span>
              </div>
              <input
                id="slider-bloom-radius"
                type="range"
                min={0}
                max={1.2}
                step={0.02}
                value={params.bloomRadius}
                disabled={!params.bloomEnabled}
                onChange={(e) =>
                  onUpdateParams({ bloomRadius: parseFloat(e.target.value) })
                }
                className="cosmic-slider disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label htmlFor="slider-bloom-threshold" className="text-slate-300">
                  Luminance Threshold
                </label>
                <span className="font-mono-tabular text-slate-200">
                  {params.bloomThreshold.toFixed(2)}
                </span>
              </div>
              <input
                id="slider-bloom-threshold"
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={params.bloomThreshold}
                disabled={!params.bloomEnabled}
                onChange={(e) =>
                  onUpdateParams({ bloomThreshold: parseFloat(e.target.value) })
                }
                className="cosmic-slider disabled:opacity-40"
              />
            </div>
          </section>

          <hr className="border-slate-800/80" />

          {/* 5. Layer Visibility */}
          <section aria-labelledby="section-layers" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2
                id="section-layers"
                className="flex items-center gap-1.5 text-xs font-semibold text-slate-200"
              >
                <Eye className="w-3.5 h-3.5 text-sky-400" />
                <span>Scene Layers</span>
              </h2>
              <button
                type="button"
                onClick={onResetDefaults}
                className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-2 cursor-pointer"
              >
                Restore Defaults
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                aria-pressed={params.showConduits}
                onClick={() =>
                  onUpdateParams({ showConduits: !params.showConduits })
                }
                className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  params.showConduits
                    ? 'bg-slate-800 border-slate-600 text-slate-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500'
                }`}
              >
                Conduits
              </button>
              <button
                type="button"
                aria-pressed={params.showOrbits}
                onClick={() =>
                  onUpdateParams({ showOrbits: !params.showOrbits })
                }
                className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  params.showOrbits
                    ? 'bg-slate-800 border-slate-600 text-slate-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500'
                }`}
              >
                Orbits
              </button>
              <button
                type="button"
                aria-pressed={params.showParticles}
                onClick={() =>
                  onUpdateParams({ showParticles: !params.showParticles })
                }
                className={`px-2 py-1.5 rounded text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  params.showParticles
                    ? 'bg-slate-800 border-slate-600 text-slate-100'
                    : 'bg-slate-900/60 border-slate-800 text-slate-500'
                }`}
              >
                Particles
              </button>
            </div>
          </section>
        </div>
      </aside>
    </>
  );
}
