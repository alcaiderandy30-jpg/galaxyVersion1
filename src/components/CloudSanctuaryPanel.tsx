import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  Download,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  BLUEPRINT_LIMITS,
  SavedWorldRecord,
  validateWorldSaveInput,
} from '../life/cloudWorlds';
import { BIOME_PRESETS } from '../life/lifeEngine';
import { BiomePresetId } from '../life/lifeTypes';

interface CloudSanctuaryPanelProps {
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
  currentBiome: BiomePresetId;
  currentSeed: number;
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

export function CloudSanctuaryPanel({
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
  currentBiome,
  currentSeed,
  onSaveNewWorld,
  onUpdateActiveWorld,
  onLoadSavedWorld,
  onDeleteSavedWorld,
  onRefreshWorlds,
}: CloudSanctuaryPanelProps) {
  const [worldName, setWorldName] = useState<string>(
    `${BIOME_PRESETS[currentBiome].name} #${currentSeed}`,
  );
  const [worldNotes, setWorldNotes] = useState<string>('');
  const [nameEdited, setNameEdited] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!nameEdited) {
      setWorldName(`${BIOME_PRESETS[currentBiome].name} #${currentSeed}`);
    }
  }, [currentBiome, currentSeed, nameEdited]);

  const activeRecord =
    savedWorlds.find((w) => w.id === activeCloudWorldId) ?? null;

  const handleSaveNew = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setStatusNotice(null);
    const check = validateWorldSaveInput(worldName, worldNotes);
    if (!check.valid) {
      setFormError(check.error);
      return;
    }
    try {
      await onSaveNewWorld(check.sanitizedName, check.sanitizedNotes);
      setStatusNotice(`Saved "${check.sanitizedName}" to Cloud Worlds.`);
    } catch {
      // handled by parent cloudError
    }
  };

  const handleUpdateActive = async () => {
    if (!activeRecord) return;
    setFormError(null);
    setStatusNotice(null);
    const check = validateWorldSaveInput(worldName, worldNotes);
    if (!check.valid) {
      setFormError(check.error);
      return;
    }
    try {
      await onUpdateActiveWorld(
        activeRecord.id,
        check.sanitizedName,
        check.sanitizedNotes,
      );
      setStatusNotice(`Updated "${check.sanitizedName}".`);
    } catch {
      // handled by parent cloudError
    }
  };

  const handleLoadRecord = (record: SavedWorldRecord) => {
    setFormError(null);
    setWorldName(record.name);
    setWorldNotes(record.notes);
    setNameEdited(true);
    setStatusNotice(`Loaded "${record.name}" into Living World.`);
    onLoadSavedWorld(record);
  };

  return (
    <section
      aria-labelledby="cloud-worlds-heading"
      className="p-4 rounded-xl bg-[#0b101d] border border-slate-800 space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Cloud className="w-4 h-4 text-sky-400" />
          <h2 id="cloud-worlds-heading" className="text-sm font-semibold text-white">
            Cloud Worlds &amp; Sync
          </h2>
        </div>
        {user && (
          <button
            type="button"
            onClick={onRefreshWorlds}
            disabled={loadingWorlds}
            aria-label="Refresh saved cloud worlds"
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingWorlds ? 'animate-spin' : ''}`}
            />
          </button>
        )}
      </div>

      {!authReady ? (
        <p className="text-xs text-slate-400">Checking cloud session...</p>
      ) : !user ? (
        <div className="space-y-3">
          <p className="text-xs text-slate-400 leading-relaxed">
            Sign in with Google to save your Living World biospheres, climate
            controls, and Gaia telemetry across sessions.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            disabled={authBusy}
            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{authBusy ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
          {authError && (
            <p role="alert" className="text-xs text-rose-300">
              {authError}
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Account Row */}
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-900/70 border border-slate-800">
            <div className="min-w-0">
              <div className="text-xs font-medium text-white truncate">
                {user.displayName || 'Earth Guardian'}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {user.email}
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              disabled={authBusy}
              className="flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer shrink-0"
            >
              <LogOut className="w-3 h-3" />
              <span>Sign out</span>
            </button>
          </div>

          {/* Save Snapshot Form */}
          <form onSubmit={handleSaveNew} className="space-y-2.5">
            <div>
              <label
                htmlFor="cloud-world-name"
                className="block text-xs text-slate-300 mb-1"
              >
                World Title
              </label>
              <input
                id="cloud-world-name"
                type="text"
                maxLength={BLUEPRINT_LIMITS.MAX_WORLD_NAME_LENGTH}
                value={worldName}
                onChange={(e) => {
                  setNameEdited(true);
                  setWorldName(e.target.value);
                  if (formError) setFormError(null);
                }}
                placeholder="Name this living world..."
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label
                htmlFor="cloud-world-notes"
                className="block text-xs text-slate-300 mb-1"
              >
                Observer Notes
              </label>
              <input
                id="cloud-world-notes"
                type="text"
                maxLength={BLUEPRINT_LIMITS.MAX_NOTES_LENGTH}
                value={worldNotes}
                onChange={(e) => setWorldNotes(e.target.value)}
                placeholder="Optional ecological notes..."
                className="w-full px-3 py-2 rounded-lg bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500"
              />
            </div>

            {formError && (
              <p role="alert" className="text-xs text-rose-300">
                {formError}
              </p>
            )}
            {cloudError && (
              <p role="alert" className="text-xs text-rose-300">
                {cloudError}
              </p>
            )}
            {statusNotice && !cloudError && !formError && (
              <p className="text-xs text-emerald-300">{statusNotice}</p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={savingWorld}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingWorld ? 'Saving...' : 'Save Snapshot'}</span>
              </button>

              {activeRecord && (
                <button
                  type="button"
                  onClick={handleUpdateActive}
                  disabled={savingWorld}
                  className="px-3 py-2 rounded-lg text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-500/40 cursor-pointer disabled:opacity-60"
                >
                  Update Loaded
                </button>
              )}
            </div>
          </form>

          {/* Saved Cloud Worlds List */}
          <div className="pt-2 border-t border-slate-800/80 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Saved Cloud Worlds</span>
              <span className="font-mono-tabular">{savedWorlds.length}</span>
            </div>

            {loadingWorlds ? (
              <p className="text-xs text-slate-400 py-3">
                Loading saved biospheres...
              </p>
            ) : savedWorlds.length === 0 ? (
              <div className="p-3 rounded-lg border border-dashed border-slate-800 text-xs text-slate-400">
                No saved worlds yet. Save a snapshot above to access it anytime.
              </div>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto cosmic-scroll pr-0.5">
                {savedWorlds.map((record) => {
                  const isActive = record.id === activeCloudWorldId;
                  const biomeLabel =
                    BIOME_PRESETS[record.biome]?.name ?? record.biome;
                  return (
                    <div
                      key={record.id}
                      className={`p-2.5 rounded-lg border transition-colors ${
                        isActive
                          ? 'bg-sky-950/30 border-sky-500/50'
                          : 'bg-slate-900/60 border-slate-800'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-white truncate">
                            {record.name}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">
                            {biomeLabel} ·{' '}
                            <span className="font-mono-tabular">
                              Seed #{record.seed}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleLoadRecord(record)}
                            aria-label={`Load ${record.name}`}
                            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-sky-200 border border-slate-700 cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>Load</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteSavedWorld(record.id)}
                            aria-label={`Delete ${record.name}`}
                            className="p-1 rounded text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-1.5 flex items-center gap-3 text-[11px] font-mono-tabular text-slate-400">
                        <span>
                          Harmony {Math.round(record.metrics.harmonyIndex)}%
                        </span>
                        <span>{record.metrics.beingCount} beings</span>
                        <span>{record.metrics.seasonName}</span>
                      </div>
                      {record.notes && (
                        <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
                          {record.notes}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
