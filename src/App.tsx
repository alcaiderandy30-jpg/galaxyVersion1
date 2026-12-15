import { useCallback, useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import { X } from 'lucide-react';
import { ControlObservatoryPage } from './components/ControlObservatoryPage';
import { ControlSidebar } from './components/ControlSidebar';
import { GalaxyViewport } from './components/GalaxyViewport';
import { WorldViewport } from './components/WorldViewport';
import {
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
} from './lib/firebase';
import {
  SavedWorldRecord,
  deleteSavedWorld,
  ensureUserProfile,
  extractRestoredControls,
  listSavedWorlds,
  saveNewWorld,
  updateExistingWorld,
} from './life/cloudWorlds';
import {
  boostBeing,
  channelPowerOfLife,
  clampWorldControls,
  createLifeWorld,
  removeBeing,
  spawnBeingsInWorld,
  stepLifeWorld,
  triggerBloomRain,
  triggerGaiaPulse,
  triggerVolcanoEruption,
} from './life/lifeEngine';
import {
  BiomePresetId,
  LifeWorldState,
  SpeciesId,
  WorldControls,
} from './life/lifeTypes';
import {
  CLUSTER_PRESETS,
  ClusterId,
  DEFAULT_SIMULATION_PARAMS,
  InspectableEntity,
  SimulationParams,
  clampSimulationParams,
} from './simulation/cosmicConfig';

type AppPage = 'world' | 'observatory' | 'galaxy';

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('world');

  // Shared Living World State (persists live across page switches)
  const worldRef = useRef<LifeWorldState>(createLifeWorld());
  const [worldVersion, setWorldVersion] = useState<number>(1);
  const [renderTick, setRenderTick] = useState<number>(0);
  const [selectedBeingId, setSelectedBeingId] = useState<string | null>(null);

  // Galaxy & Tower of Life State
  const [sidebarOpen, setSidebarOpen] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 768;
    }
    return true;
  });
  const [galaxyParams, setGalaxyParams] = useState<SimulationParams>(
    DEFAULT_SIMULATION_PARAMS,
  );
  const [activeCluster, setActiveCluster] = useState<ClusterId>('overview');
  const [cameraCommandVersion, setCameraCommandVersion] = useState<number>(0);
  const [selectedCosmicEntity, setSelectedCosmicEntity] =
    useState<InspectableEntity | null>(null);

  // Firebase Auth & Cloud Worlds State
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [authBusy, setAuthBusy] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [savedWorlds, setSavedWorlds] = useState<SavedWorldRecord[]>([]);
  const [loadingWorlds, setLoadingWorlds] = useState<boolean>(false);
  const [savingWorld, setSavingWorld] = useState<boolean>(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [activeCloudWorldId, setActiveCloudWorldId] = useState<string | null>(
    null,
  );

  const bumpSnapshot = useCallback(() => {
    setRenderTick((t) => (t + 1) % 1000000);
  }, []);

  const refreshCloudWorlds = useCallback(async (uid: string) => {
    setLoadingWorlds(true);
    setCloudError(null);
    try {
      const worlds = await listSavedWorlds(uid);
      setSavedWorlds(worlds);
    } catch (error) {
      setCloudError(
        error instanceof Error
          ? error.message
          : 'Failed to load saved cloud worlds.',
      );
    } finally {
      setLoadingWorlds(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = subscribeAuthState(({ authReady: ready, user: u }) => {
      setAuthReady(ready);
      setUser(u);
      if (ready && u) {
        void (async () => {
          try {
            await ensureUserProfile(u);
            await refreshCloudWorlds(u.uid);
          } catch (error) {
            setCloudError(
              error instanceof Error
                ? error.message
                : 'Cloud profile sync failed.',
            );
          }
        })();
      } else {
        setSavedWorlds([]);
        setActiveCloudWorldId(null);
        setCloudError(null);
      }
    });
    return unsubscribe;
  }, [refreshCloudWorlds]);

  // Keep Living World ticking in real time while user is on the See & Control page
  useEffect(() => {
    if (activePage === 'world') return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 0.2);
      last = now;
      stepLifeWorld(worldRef.current, dt);
      if (activePage === 'observatory') {
        bumpSnapshot();
      }
    }, 180);
    return () => window.clearInterval(timer);
  }, [activePage, bumpSnapshot]);

  useEffect(() => {
    document.body.dataset.page = activePage;
    document.body.dataset.activeCluster = activeCluster;
    document.body.dataset.palette = galaxyParams.paletteId;
  }, [activePage, activeCluster, galaxyParams.paletteId]);

  // Living World Handlers
  const handleUpdateWorldControls = useCallback(
    (patch: Partial<WorldControls>) => {
      worldRef.current.controls = clampWorldControls({
        ...worldRef.current.controls,
        ...patch,
      });
      bumpSnapshot();
    },
    [bumpSnapshot],
  );

  const handleCreateNewWorld = useCallback(
    (biome: BiomePresetId, seed: number) => {
      const prev = worldRef.current.controls;
      worldRef.current = createLifeWorld({
        ...prev,
        biome,
        seed,
      });
      setSelectedBeingId(null);
      setWorldVersion((v) => v + 1);
      bumpSnapshot();
    },
    [bumpSnapshot],
  );

  const handleSpawnSpecies = useCallback(
    (species: SpeciesId, count: number) => {
      spawnBeingsInWorld(worldRef.current, species, count);
      bumpSnapshot();
    },
    [bumpSnapshot],
  );

  const handleTriggerRain = useCallback(() => {
    triggerBloomRain(worldRef.current);
    bumpSnapshot();
  }, [bumpSnapshot]);

  const handleTriggerGaiaPulse = useCallback(() => {
    triggerGaiaPulse(worldRef.current);
    bumpSnapshot();
  }, [bumpSnapshot]);

  const handleChannelPowerOfLife = useCallback(() => {
    const res = channelPowerOfLife(worldRef.current, 'manual');
    if (!res.activated) {
      triggerGaiaPulse(worldRef.current);
    }
    bumpSnapshot();
  }, [bumpSnapshot]);

  const handleTriggerVolcanoEruption = useCallback(() => {
    triggerVolcanoEruption(worldRef.current);
    bumpSnapshot();
  }, [bumpSnapshot]);

  const handleBoostBeing = useCallback(
    (id: string) => {
      boostBeing(worldRef.current, id);
      bumpSnapshot();
    },
    [bumpSnapshot],
  );

  const handleRemoveBeing = useCallback(
    (id: string) => {
      removeBeing(worldRef.current, id);
      if (selectedBeingId === id) {
        setSelectedBeingId(null);
      }
      bumpSnapshot();
    },
    [selectedBeingId, bumpSnapshot],
  );

  const handleFocusBeingIn3D = useCallback((id: string) => {
    setSelectedBeingId(id);
    setActivePage('world');
  }, []);

  // Cloud Worlds & Auth Handlers
  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (error) {
      const msg =
        error instanceof Error ? error.message : 'Google sign-in failed.';
      setAuthError(
        msg.includes('popup-closed-by-user')
          ? 'Sign-in popup was closed before completing.'
          : msg,
      );
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
    } catch (error) {
      setAuthError(
        error instanceof Error ? error.message : 'Sign-out failed.',
      );
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleSaveNewCloudWorld = useCallback(
    async (name: string, notes: string) => {
      if (!user) return;
      setSavingWorld(true);
      setCloudError(null);
      try {
        const newId = await saveNewWorld(user, name, notes, worldRef.current);
        setActiveCloudWorldId(newId);
        await refreshCloudWorlds(user.uid);
      } catch (error) {
        setCloudError(
          error instanceof Error ? error.message : 'Unable to save world.',
        );
        throw error;
      } finally {
        setSavingWorld(false);
      }
    },
    [user, refreshCloudWorlds],
  );

  const handleUpdateCloudWorld = useCallback(
    async (worldId: string, name: string, notes: string) => {
      if (!user) return;
      setSavingWorld(true);
      setCloudError(null);
      try {
        await updateExistingWorld(
          user,
          worldId,
          name,
          notes,
          worldRef.current,
        );
        await refreshCloudWorlds(user.uid);
      } catch (error) {
        setCloudError(
          error instanceof Error ? error.message : 'Unable to update world.',
        );
        throw error;
      } finally {
        setSavingWorld(false);
      }
    },
    [user, refreshCloudWorlds],
  );

  const handleLoadCloudWorld = useCallback(
    (record: SavedWorldRecord) => {
      const restored = extractRestoredControls(record);
      worldRef.current = createLifeWorld(restored);
      setSelectedBeingId(null);
      setActiveCloudWorldId(record.id);
      setWorldVersion((v) => v + 1);
      bumpSnapshot();
    },
    [bumpSnapshot],
  );

  const handleDeleteCloudWorld = useCallback(
    async (worldId: string) => {
      if (!user) return;
      setCloudError(null);
      try {
        await deleteSavedWorld(worldId);
        if (activeCloudWorldId === worldId) {
          setActiveCloudWorldId(null);
        }
        await refreshCloudWorlds(user.uid);
      } catch (error) {
        setCloudError(
          error instanceof Error ? error.message : 'Unable to delete world.',
        );
      }
    },
    [user, activeCloudWorldId, refreshCloudWorlds],
  );

  // Galaxy Handlers
  const handleUpdateGalaxyParams = useCallback(
    (patch: Partial<SimulationParams>) => {
      setGalaxyParams((prev) => clampSimulationParams({ ...prev, ...patch }));
    },
    [],
  );

  const handleSelectCluster = useCallback((id: ClusterId) => {
    setActiveCluster(id);
    setCameraCommandVersion((v) => v + 1);
  }, []);

  const handleResetGalaxyView = useCallback(() => {
    setActiveCluster('overview');
    setSelectedCosmicEntity(null);
    setCameraCommandVersion((v) => v + 1);
  }, []);

  const handleResetGalaxyDefaults = useCallback(() => {
    setGalaxyParams(DEFAULT_SIMULATION_PARAMS);
  }, []);

  const currentPreset =
    CLUSTER_PRESETS.find((c) => c.id === activeCluster) ?? CLUSTER_PRESETS[0];

  // Read live world snapshot values (renderTick triggers re-reads)
  void renderTick;
  const worldState = worldRef.current;
  const selectedBeing =
    worldState.beings.find((b) => b.id === selectedBeingId) ?? null;

  const isCurrentPaused =
    activePage === 'galaxy' ? galaxyParams.paused : worldState.controls.paused;

  const handleTopTogglePause = () => {
    if (activePage === 'galaxy') {
      handleUpdateGalaxyParams({ paused: !galaxyParams.paused });
    } else {
      handleUpdateWorldControls({ paused: !worldState.controls.paused });
    }
  };

  return (
    <div className="w-screen h-screen flex flex-col overflow-hidden bg-[#05070d] text-slate-100">
      {/* Three-Zone Top Bar Contract */}
      <header className="h-12 shrink-0 px-2 sm:px-6 bg-[#080c16] border-b border-slate-800/90 flex items-center justify-between gap-1.5 sm:gap-8 z-40">
        {/* Zone 1: Single-line Brand Wordmark */}
        <span className="font-display text-[13px] sm:text-base font-bold tracking-wide text-white whitespace-nowrap shrink-0">
          Aetherion
        </span>

        {/* Zone 2: Clean Single-Line Page Links */}
        <nav
          aria-label="Primary pages"
          className="flex items-center gap-2 sm:gap-7 text-[10.5px] sm:text-sm font-medium shrink-0"
        >
          <button
            type="button"
            onClick={() => setActivePage('world')}
            aria-current={activePage === 'world' ? 'page' : undefined}
            className={`py-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activePage === 'world'
                ? 'border-emerald-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Living World
          </button>
          <button
            type="button"
            onClick={() => setActivePage('observatory')}
            aria-current={activePage === 'observatory' ? 'page' : undefined}
            className={`py-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activePage === 'observatory'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            See &amp; Control
          </button>
          <button
            type="button"
            onClick={() => setActivePage('galaxy')}
            aria-current={activePage === 'galaxy' ? 'page' : undefined}
            className={`py-3 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              activePage === 'galaxy'
                ? 'border-amber-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-100'
            }`}
          >
            Cosmic Galaxy
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleTopTogglePause}
            className="px-2 sm:px-3.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isCurrentPaused ? 'Resume' : 'Pause'}
          </button>
        </div>
      </header>

      {/* Active Page Content */}
      <main className="relative flex-1 min-h-0 overflow-hidden">
        {activePage === 'world' && (
          <WorldViewport
            worldRef={worldRef}
            worldVersion={worldVersion}
            selectedBeingId={selectedBeingId}
            onSelectBeing={setSelectedBeingId}
            onTickSnapshot={bumpSnapshot}
            onSpawnSpecies={handleSpawnSpecies}
            onTriggerRain={handleTriggerRain}
            onChannelPowerOfLife={handleChannelPowerOfLife}
            onTriggerEruption={handleTriggerVolcanoEruption}
            onToggleAutoManage={() =>
              handleUpdateWorldControls({
                autoManage: !worldState.controls.autoManage,
              })
            }
            onBoostBeing={handleBoostBeing}
            onTogglePause={() =>
              handleUpdateWorldControls({ paused: !worldState.controls.paused })
            }
            onOpenObservatory={() => setActivePage('observatory')}
            paused={worldState.controls.paused}
            autoManage={worldState.controls.autoManage}
            simSpeed={worldState.controls.simSpeed}
            selectedBeing={selectedBeing}
          />
        )}

        {activePage === 'observatory' && (
          <ControlObservatoryPage
            world={worldState}
            selectedBeingId={selectedBeingId}
            onSelectBeing={setSelectedBeingId}
            onFocusBeingIn3D={handleFocusBeingIn3D}
            onUpdateControls={handleUpdateWorldControls}
            onCreateNewWorld={handleCreateNewWorld}
            onSpawnSpecies={handleSpawnSpecies}
            onTriggerRain={handleTriggerRain}
            onTriggerGaiaPulse={handleTriggerGaiaPulse}
            onChannelPowerOfLife={handleChannelPowerOfLife}
            onTriggerEruption={handleTriggerVolcanoEruption}
            onBoostBeing={handleBoostBeing}
            onRemoveBeing={handleRemoveBeing}
            authReady={authReady}
            user={user}
            authBusy={authBusy}
            authError={authError}
            onSignIn={() => void handleSignIn()}
            onSignOut={() => void handleSignOut()}
            savedWorlds={savedWorlds}
            loadingWorlds={loadingWorlds}
            savingWorld={savingWorld}
            cloudError={cloudError}
            activeCloudWorldId={activeCloudWorldId}
            onSaveNewWorld={handleSaveNewCloudWorld}
            onUpdateActiveWorld={handleUpdateCloudWorld}
            onLoadSavedWorld={handleLoadCloudWorld}
            onDeleteSavedWorld={handleDeleteCloudWorld}
            onRefreshWorlds={() => {
              if (user) void refreshCloudWorlds(user.uid);
            }}
          />
        )}

        {activePage === 'galaxy' && (
          <>
            <GalaxyViewport
              params={galaxyParams}
              activeCluster={activeCluster}
              cameraCommandVersion={cameraCommandVersion}
              onSelectEntity={setSelectedCosmicEntity}
              onClusterFocusChange={setActiveCluster}
            />

            <ControlSidebar
              open={sidebarOpen}
              onToggleOpen={() => setSidebarOpen((o) => !o)}
              params={galaxyParams}
              activeCluster={activeCluster}
              onSelectCluster={handleSelectCluster}
              onResetView={handleResetGalaxyView}
              onUpdateParams={handleUpdateGalaxyParams}
              onResetDefaults={handleResetGalaxyDefaults}
            />

            {/* Top-Right Compact Active Region Summary */}
            <div className="fixed top-15 right-3 sm:top-16 sm:right-4 z-10 max-w-[210px] sm:max-w-sm pointer-events-none">
              <div className="px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-lg bg-[#090d18]/90 border border-slate-800/90 text-right">
                <div className="font-display text-xs sm:text-sm font-semibold text-slate-100 truncate">
                  {currentPreset.name}
                </div>
                <div className="text-[10px] sm:text-[11px] text-slate-400 mt-0.5 truncate">
                  <span>{currentPreset.sector}</span>
                  <span aria-hidden="true" className="mx-1.5 hidden sm:inline">
                    ·
                  </span>
                  <span className="font-mono-tabular hidden sm:inline">
                    {currentPreset.stellarCount}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom-Right Selected Object Inspector */}
            <div className="fixed bottom-4 right-4 z-10 max-w-xs sm:max-w-sm">
              {selectedCosmicEntity ? (
                <div
                  role="region"
                  aria-label="Selected celestial object details"
                  className="p-3.5 rounded-lg bg-[#090d18]/95 border border-slate-700/80 text-slate-100"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-[11px] text-sky-400 font-medium">
                        {selectedCosmicEntity.kind}
                      </div>
                      <div className="font-display text-sm font-semibold text-white truncate">
                        {selectedCosmicEntity.name}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {selectedCosmicEntity.subtitle}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedCosmicEntity(null)}
                      aria-label="Close object inspector"
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-2.5 pt-2.5 border-t border-slate-800/90 grid grid-cols-3 gap-2">
                    {selectedCosmicEntity.metrics.map((m) => (
                      <div key={m.label}>
                        <div className="text-[10px] text-slate-400 truncate">
                          {m.label}
                        </div>
                        <div className="text-xs font-mono-tabular text-slate-100 truncate">
                          {m.value}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="px-3 py-1.5 rounded-md bg-[#090d18]/85 border border-slate-800/80 text-[11px] text-slate-400 pointer-events-none hidden sm:block">
                  Drag to rotate · Scroll to zoom · Click planets or Tower nodes to inspect
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
