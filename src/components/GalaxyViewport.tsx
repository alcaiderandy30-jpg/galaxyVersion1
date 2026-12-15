import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  CLUSTER_PRESETS,
  COLOR_PALETTES,
  ClusterId,
  InspectableEntity,
  SimulationParams,
  dampScalar,
} from '../simulation/cosmicConfig';
import { buildClustersAndGalaxy } from '../scene/buildClustersAndGalaxy';
import { buildSolarSystem } from '../scene/buildSolarSystem';
import { buildTowerOfLife } from '../scene/buildTowerOfLife';
import {
  createBrushedMetalRoughnessMap,
  createRadialGlowTexture,
} from '../scene/proceduralTextures';

interface GalaxyViewportProps {
  params: SimulationParams;
  activeCluster: ClusterId;
  cameraCommandVersion: number;
  onSelectEntity: (entity: InspectableEntity | null) => void;
  onClusterFocusChange?: (clusterId: ClusterId) => void;
}

// Pre-allocated scratch math helpers (zero GC inside animation loop)
const _raycaster = new THREE.Raycaster();
const _pointerNdc = new THREE.Vector2();
const _desiredCamPos = new THREE.Vector3();
const _desiredTarget = new THREE.Vector3();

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

export function GalaxyViewport({
  params,
  activeCluster,
  cameraCommandVersion,
  onSelectEntity,
  onClusterFocusChange,
}: GalaxyViewportProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const onSelectEntityRef = useRef(onSelectEntity);
  onSelectEntityRef.current = onSelectEntity;

  const onClusterFocusRef = useRef(onClusterFocusChange);
  onClusterFocusRef.current = onClusterFocusChange;

  const flyStateRef = useRef<{
    active: boolean;
    camPos: [number, number, number];
    targetPos: [number, number, number];
  }>({
    active: false,
    camPos: CLUSTER_PRESETS[0].cameraPos,
    targetPos: CLUSTER_PRESETS[0].targetPos,
  });

  // Trigger smooth camera fly-to whenever cluster selection or reset increments
  useEffect(() => {
    const preset =
      CLUSTER_PRESETS.find((c) => c.id === activeCluster) ?? CLUSTER_PRESETS[0];
    flyStateRef.current = {
      active: cameraCommandVersion > 0,
      camPos: preset.cameraPos,
      targetPos: preset.targetPos,
    };
  }, [activeCluster, cameraCommandVersion]);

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
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.dataset.testid = 'galaxy-canvas';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const bgHex = 0x05070d;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0028);

    // Mandatory studio environment map on every device for crisp metallic reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(52, width / height, 0.25, 650);
    camera.position.set(...CLUSTER_PRESETS[0].cameraPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CLUSTER_PRESETS[0].targetPos);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.055;
    controls.minDistance = 4;
    controls.maxDistance = 210;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 0.95;
    controls.panSpeed = 0.75;
    controls.update();

    // Cancel scripted fly-to as soon as user interacts manually
    const onControlStart = () => {
      flyStateRef.current.active = false;
    };
    controls.addEventListener('start', onControlStart);

    // Warm/cool 3-point galactic lighting rig
    const keyLight = new THREE.DirectionalLight('#fff1d6', 2.4);
    keyLight.position.set(35, 55, 42);
    scene.add(keyLight);

    const fillLight = new THREE.HemisphereLight('#7dd3fc', '#0f172a', 1.15);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight('#818cf8', 1.25);
    rimLight.position.set(-45, -20, -40);
    scene.add(rimLight);

    const towerCoreLight = new THREE.PointLight('#fbbf24', 28, 70, 1.4);
    towerCoreLight.position.set(0, 4, 0);
    scene.add(towerCoreLight);

    // Procedural shared textures
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const roughnessMap = createBrushedMetalRoughnessMap();
    const glowTex = createRadialGlowTexture();
    const initialPalette = COLOR_PALETTES[paramsRef.current.paletteId];

    // Assemble procedural 3D modules
    const tower = buildTowerOfLife(
      initialPalette,
      roughnessMap,
      glowTex,
      isSoftwareGl,
    );
    const solarSystem = buildSolarSystem(glowTex, maxAniso);
    const galaxy = buildClustersAndGalaxy(initialPalette, glowTex, roughnessMap);

    scene.add(tower.group);
    scene.add(solarSystem.group);
    scene.add(galaxy.group);

    const interactables: THREE.Object3D[] = [
      ...tower.interactables,
      ...solarSystem.interactables,
      ...galaxy.interactables,
    ];

    // Post-processing EffectComposer + UnrealBloomPass (GPU path; skipped on software WebGL)
    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (!isSoftwareGl) {
      composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        paramsRef.current.bloomStrength,
        paramsRef.current.bloomRadius,
        paramsRef.current.bloomThreshold,
      );
      composer.addPass(bloomPass);

      const outputPass = new OutputPass();
      composer.addPass(outputPass);
    }

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Raycasting on pointer click (distinguish click from drag)
    let downX = 0;
    let downY = 0;
    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved > 6) return;

      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      _raycaster.setFromCamera(_pointerNdc, camera);
      const hits = _raycaster.intersectObjects(interactables, false);
      if (hits.length > 0) {
        const entity = hits[0].object.userData.inspectEntity as
          | InspectableEntity
          | undefined;
        if (entity) {
          onSelectEntityRef.current(entity);
          if (entity.clusterId && onClusterFocusRef.current) {
            onClusterFocusRef.current(entity.clusterId);
          }
          return;
        }
      }
      onSelectEntityRef.current(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // WebGL context resilience
    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener(
      'webglcontextrestored',
      onContextRestored,
    );

    // Resize observer / handler
    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(w, h);
      }
    };
    window.addEventListener('resize', onResize);

    // Main animation loop with software-WebGL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    let lastTimestamp = performance.now();
    let particleElapsed = 0;
    let orbitElapsed = 0;
    let realElapsed = 0;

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
      const dt = Math.min((now - lastTimestamp) / 1000, 0.1);
      lastTimestamp = now;

      const cur = paramsRef.current;
      const palette = COLOR_PALETTES[cur.paletteId];

      if (!cur.paused) {
        realElapsed += dt;
        particleElapsed += dt * cur.particleSpeed;
        orbitElapsed += dt * cur.orbitSpeed;
      }

      // Smooth exponential camera fly-to when a preset is triggered
      if (flyStateRef.current.active) {
        _desiredCamPos.set(...flyStateRef.current.camPos);
        _desiredTarget.set(...flyStateRef.current.targetPos);

        const lambda = 4.6;
        camera.position.x = dampScalar(camera.position.x, _desiredCamPos.x, lambda, dt);
        camera.position.y = dampScalar(camera.position.y, _desiredCamPos.y, lambda, dt);
        camera.position.z = dampScalar(camera.position.z, _desiredCamPos.z, lambda, dt);

        controls.target.x = dampScalar(controls.target.x, _desiredTarget.x, lambda, dt);
        controls.target.y = dampScalar(controls.target.y, _desiredTarget.y, lambda, dt);
        controls.target.z = dampScalar(controls.target.z, _desiredTarget.z, lambda, dt);

        if (
          camera.position.distanceTo(_desiredCamPos) < 0.08 &&
          controls.target.distanceTo(_desiredTarget) < 0.08
        ) {
          camera.position.copy(_desiredCamPos);
          controls.target.copy(_desiredTarget);
          flyStateRef.current.active = false;
        }
      }

      controls.update();

      towerCoreLight.color.set(palette.towerNodeColor);
      tower.update(realElapsed, palette, cur.particleSpeed, cur.showConduits);
      solarSystem.update(orbitElapsed, realElapsed, cur.showOrbits);
      galaxy.update(
        particleElapsed,
        realElapsed,
        palette,
        cur.particleScale,
        cur.showParticles,
        pixelRatio,
      );

      if (!contextLost) {
        if (composer && bloomPass && cur.bloomEnabled && !isSoftwareGl) {
          bloomPass.enabled = true;
          bloomPass.strength = cur.bloomStrength;
          bloomPass.radius = cur.bloomRadius;
          bloomPass.threshold = cur.bloomThreshold;
          composer.render();
        } else {
          if (bloomPass) bloomPass.enabled = false;
          renderer.render(scene, camera);
        }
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
      renderer.domElement.removeEventListener(
        'webglcontextrestored',
        onContextRestored,
      );

      controls.dispose();
      tower.dispose();
      solarSystem.dispose();
      galaxy.dispose();
      roughnessMap.dispose();
      glowTex.dispose();
      envTarget.dispose();
      composer?.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      className="fixed top-12 inset-x-0 bottom-0 cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D galaxy simulation viewport"
    />
  );
}
