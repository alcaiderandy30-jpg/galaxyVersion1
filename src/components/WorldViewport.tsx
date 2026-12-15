import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BIOME_PRESETS,
  stepLifeWorld,
} from '../life/lifeEngine';
import { LifeWorldState, LivingBeing, SpeciesId } from '../life/lifeTypes';
import { buildLivingWorldScene } from '../scene/buildLivingWorld';
import { createRadialGlowTexture } from '../scene/proceduralTextures';
import { dampScalar } from '../simulation/cosmicConfig';
import {
  ChevronDown,
  ChevronUp,
  CloudRain,
  Crosshair,
  Heart,
  Pause,
  Play,
  Plus,
  SlidersHorizontal,
  X,
} from 'lucide-react';

interface WorldViewportProps {
  worldRef: React.MutableRefObject<LifeWorldState>;
  worldVersion: number;
  selectedBeingId: string | null;
  onSelectBeing: (id: string | null) => void;
  onTickSnapshot: () => void;
  onSpawnSpecies: (species: SpeciesId, count: number) => void;
  onTriggerRain: () => void;
  onBoostBeing: (id: string) => void;
  onTogglePause: () => void;
  onOpenObservatory: () => void;
  paused: boolean;
  simSpeed: number;
  selectedBeing: LivingBeing | null;
}

const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _followPos = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();
const _dayColor = new THREE.Color();
const _nightColor = new THREE.Color();
const _skyColor = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function WorldViewport({
  worldRef,
  worldVersion,
  selectedBeingId,
  onSelectBeing,
  onTickSnapshot,
  onSpawnSpecies,
  onTriggerRain,
  onBoostBeing,
  onTogglePause,
  onOpenObservatory,
  paused,
  simSpeed,
  selectedBeing,
}: WorldViewportProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [followSelected, setFollowSelected] = useState(false);
  const [cameraMode, setCameraMode] = useState<'overview' | 'lakefront'>('overview');

  const selectedIdRef = useRef(selectedBeingId);
  selectedIdRef.current = selectedBeingId;

  const followRef = useRef(followSelected);
  followRef.current = followSelected;

  const onSelectRef = useRef(onSelectBeing);
  onSelectRef.current = onSelectBeing;

  const onSnapshotRef = useRef(onTickSnapshot);
  onSnapshotRef.current = onTickSnapshot;

  const flyPresetRef = useRef<{
    active: boolean;
    camPos: [number, number, number];
    targetPos: [number, number, number];
  }>({
    active: false,
    camPos: [36, 26, 42],
    targetPos: [0, 1, 0],
  });

  const sceneHandleRef = useRef<ReturnType<typeof buildLivingWorldScene> | null>(
    null,
  );

  // Rebuild terrain/flora whenever user generates a new world or changes biome
  useEffect(() => {
    if (sceneHandleRef.current) {
      const w = worldRef.current;
      sceneHandleRef.current.rebuildTerrainAndFlora(
        w.controls.seed,
        w.controls.biome,
        w.flora,
      );
    }
  }, [worldVersion, worldRef]);

  useEffect(() => {
    if (!selectedBeingId) {
      setFollowSelected(false);
    }
  }, [selectedBeingId]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.dataset.testid = 'world-canvas';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const initialBiome = BIOME_PRESETS[worldRef.current.controls.biome];
    scene.background = new THREE.Color(initialBiome.skyDayHex);
    scene.fog = new THREE.FogExp2(initialBiome.skyDayHex, 0.0085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.3, 400);
    camera.position.set(36, 26, 42);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 8;
    controls.maxDistance = 110;
    controls.maxPolarAngle = Math.PI / 2 - 0.06;
    controls.update();

    const onControlStart = () => {
      flyPresetRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Warm sun directional key light + cool HemisphereLight fill
    const sunLight = new THREE.DirectionalLight('#fff3d6', 2.4);
    sunLight.position.set(28, 40, 22);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.left = -45;
      sunLight.shadow.camera.right = 45;
      sunLight.shadow.camera.top = 45;
      sunLight.shadow.camera.bottom = -45;
      sunLight.shadow.camera.near = 5;
      sunLight.shadow.camera.far = 120;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const hemiLight = new THREE.HemisphereLight('#bae6fd', '#1e293b', 1.1);
    scene.add(hemiLight);

    const glowTex = createRadialGlowTexture();
    const livingScene = buildLivingWorldScene(worldRef.current, glowTex);
    sceneHandleRef.current = livingScene;
    scene.add(livingScene.group);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycast click to select a living being
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(livingScene.interactables, false);
      if (hits.length > 0) {
        const beingId = hits[0].object.userData.beingId as string | undefined;
        if (beingId) {
          onSelectRef.current(beingId);
          return;
        }
      }
      onSelectRef.current(null);
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let realElapsed = 0;
    let lastUiSync = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      realElapsed += dt;

      const world = worldRef.current;
      stepLifeWorld(world, dt);

      // Update day/night lighting & horizon fog smoothly
      const biome = BIOME_PRESETS[world.controls.biome];
      const dayAngle = world.controls.timeOfDay * Math.PI * 2;
      const daylight = Math.max(0.15, Math.sin(dayAngle) * 0.5 + 0.55);
      _dayColor.set(biome.skyDayHex);
      _nightColor.set(biome.skyNightHex);
      _skyColor.copy(_nightColor).lerp(_dayColor, daylight);
      (scene.background as THREE.Color).copy(_skyColor);
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_skyColor);
      }
      sunLight.intensity = (0.55 + daylight * 2.1) * world.controls.sunlight;
      sunLight.position.set(
        Math.cos(dayAngle) * 38,
        14 + daylight * 32,
        Math.sin(dayAngle) * 28,
      );
      hemiLight.intensity = 0.45 + daylight * 0.85;

      // Sync 3D meshes with simulation state
      livingScene.syncWorld(world, selectedIdRef.current, realElapsed);

      // Smooth follow selected being or camera preset
      if (
        followRef.current &&
        selectedIdRef.current &&
        livingScene.getSelectedPosition(selectedIdRef.current, _followPos)
      ) {
        controls.target.x = dampScalar(controls.target.x, _followPos.x, 5.0, dt);
        controls.target.y = dampScalar(controls.target.y, _followPos.y + 0.8, 5.0, dt);
        controls.target.z = dampScalar(controls.target.z, _followPos.z, 5.0, dt);
      } else if (flyPresetRef.current.active) {
        _desiredCamPos.set(...flyPresetRef.current.camPos);
        _desiredTarget.set(...flyPresetRef.current.targetPos);
        camera.position.x = dampScalar(camera.position.x, _desiredCamPos.x, 4.5, dt);
        camera.position.y = dampScalar(camera.position.y, _desiredCamPos.y, 4.5, dt);
        camera.position.z = dampScalar(camera.position.z, _desiredCamPos.z, 4.5, dt);
        controls.target.x = dampScalar(controls.target.x, _desiredTarget.x, 4.5, dt);
        controls.target.y = dampScalar(controls.target.y, _desiredTarget.y, 4.5, dt);
        controls.target.z = dampScalar(controls.target.z, _desiredTarget.z, 4.5, dt);
        if (camera.position.distanceTo(_desiredCamPos) < 0.15) {
          flyPresetRef.current.active = false;
        }
      }

      controls.update();

      if (!contextLost) {
        renderer.render(scene, camera);
      }

      // Throttle React UI snapshot sync to ~5Hz
      if (now - lastUiSync > 200) {
        lastUiSync = now;
        onSnapshotRef.current();
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', onControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      controls.dispose();
      livingScene.dispose();
      sceneHandleRef.current = null;
      glowTex.dispose();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [worldRef]);

  const handleCameraMode = (mode: 'overview' | 'lakefront') => {
    setCameraMode(mode);
    setFollowSelected(false);
    if (mode === 'overview') {
      flyPresetRef.current = {
        active: true,
        camPos: [36, 26, 42],
        targetPos: [0, 1, 0],
      };
    } else {
      flyPresetRef.current = {
        active: true,
        camPos: [14, 9, 18],
        targetPos: [0, 0.5, 0],
      };
    }
  };

  const w = worldRef.current;
  const biome = BIOME_PRESETS[w.controls.biome];

  return (
    <div className="relative w-full h-full overflow-hidden">
      <div
        ref={mountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label="Interactive 3D living world biosphere viewport"
      />

      {/* Top-Left Biome Summary */}
      <div className="fixed top-16 left-4 z-10 pointer-events-none hidden sm:block">
        <div className="px-3.5 py-2 rounded-lg bg-[#080c16]/90 border border-slate-800/90">
          <div className="font-display text-sm font-semibold text-slate-100">
            {biome.name}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5 font-mono-tabular">
            Seed #{w.controls.seed} · {w.beings.length} Living Beings · {simSpeed.toFixed(1)}×
          </div>
        </div>
      </div>

      {/* Top-Right Selected Living Being Inspector */}
      {selectedBeing && (
        <div
          role="region"
          aria-label="Selected living being inspector"
          className="fixed top-16 right-4 z-20 w-72 max-w-[90vw] p-3.5 rounded-lg bg-[#080c16]/95 border border-slate-700/80 text-slate-100"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] text-emerald-400 font-medium capitalize">
                {selectedBeing.species} · Gen {selectedBeing.generation}
              </div>
              <div className="font-display text-sm font-semibold text-white truncate">
                {selectedBeing.name}
              </div>
              <div className="text-xs text-slate-400">
                State: <span className="text-slate-200">{selectedBeing.state}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSelectBeing(null)}
              aria-label="Close creature inspector"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
            <div>
              <div className="text-[10px] text-slate-400">Energy</div>
              <div className="font-mono-tabular text-slate-100">
                {Math.round(selectedBeing.energy)}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Hydration</div>
              <div className="font-mono-tabular text-slate-100">
                {Math.round(selectedBeing.hydration)}%
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-400">Age</div>
              <div className="font-mono-tabular text-slate-100">
                {Math.round(selectedBeing.age)}s
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFollowSelected((f) => !f)}
              aria-pressed={followSelected}
              className={`flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium border cursor-pointer transition-colors ${
                followSelected
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" />
              <span>{followSelected ? 'Following' : 'Follow'}</span>
            </button>
            <button
              type="button"
              onClick={() => onBoostBeing(selectedBeing.id)}
              className="flex-1 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium bg-emerald-600/25 border border-emerald-500/50 text-emerald-200 hover:bg-emerald-600/35 cursor-pointer transition-colors"
            >
              <Heart className="w-3.5 h-3.5" />
              <span>Nourish</span>
            </button>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Action Dock (<= 15% height, solid rgba surface) */}
      <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          aria-expanded={!dockCollapsed}
          aria-label={dockCollapsed ? 'Show world quick bar' : 'Hide world quick bar'}
          className="flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#080c16]/95 border border-b-0 border-slate-700/80 text-[11px] text-slate-300 hover:text-white cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Quick Bar</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Quick Bar</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="px-2.5 py-1.5 rounded-xl bg-[#080c16]/95 border border-slate-700/80 flex flex-wrap sm:flex-nowrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={onTogglePause}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 cursor-pointer whitespace-nowrap shrink-0"
            >
              {paused ? (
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

            <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-md border border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => handleCameraMode('overview')}
                className={`px-2 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                  cameraMode === 'overview' && !followSelected
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Island View
              </button>
              <button
                type="button"
                onClick={() => handleCameraMode('lakefront')}
                className={`px-2 py-1 rounded text-xs font-medium cursor-pointer whitespace-nowrap ${
                  cameraMode === 'lakefront' && !followSelected
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Lakefront
              </button>
            </div>

            <button
              type="button"
              onClick={() => onSpawnSpecies('herbivore', 3)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-200 border border-emerald-500/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Herbivores</span>
            </button>

            <button
              type="button"
              onClick={() => onSpawnSpecies('predator', 1)}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-rose-600/20 hover:bg-rose-600/30 text-rose-200 border border-rose-500/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Predator</span>
            </button>

            <button
              type="button"
              onClick={onTriggerRain}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium bg-sky-600/20 hover:bg-sky-600/30 text-sky-200 border border-sky-500/40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <CloudRain className="w-3.5 h-3.5" />
              <span>Rain Bloom</span>
            </button>

            <button
              type="button"
              onClick={onOpenObservatory}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>See &amp; Control</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
