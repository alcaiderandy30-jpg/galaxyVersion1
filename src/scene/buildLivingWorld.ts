import * as THREE from 'three';
import {
  BIOME_PRESETS,
  terrainHeightAt,
} from '../life/lifeEngine';
import {
  BiomePresetId,
  FloraPatch,
  GaiaState,
  LifeWorldState,
  LivingBeing,
  SpeciesId,
} from '../life/lifeTypes';

export interface LivingWorldSceneHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  rebuildTerrainAndFlora: (
    seed: number,
    biomeId: BiomePresetId,
    flora: FloraPatch[],
    gaia: GaiaState,
  ) => void;
  syncWorld: (
    world: LifeWorldState,
    selectedId: string | null,
    realTime: number,
  ) => void;
  getSelectedPosition: (id: string, out: THREE.Vector3) => boolean;
  dispose: () => void;
}

interface BeingRig {
  id: string;
  species: SpeciesId;
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  tailGroup: THREE.Group | null;
  legs: THREE.Group[];
  wings: THREE.Group[];
  auraSprite: THREE.Sprite | null;
  awarenessHalo: THREE.Sprite;
  hitProxy: THREE.Mesh;
  phase: number;
  animCycle: number;
  prevHeading: number;
}

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();
const _volcRockColor = new THREE.Color('#282b34');
const _volcCharColor = new THREE.Color('#5c2214');
const _volcEmberColor = new THREE.Color('#b44214');
const MAX_LINK_SEGMENTS = 48;
const TERRAIN_CENTER_X = 32;
const TERRAIN_CENTER_Z = -6;
const VOLCANO_SMOKE_COUNT = 120;
const VOLCANO_EMBER_COUNT = 90;

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(0, 0, 0, 0.55)');
  grad.addColorStop(0.6, 'rgba(0, 0, 0, 0.2)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createTerrainDetailMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  let s = 1337;
  for (let i = 0; i < 1800; i++) {
    s = (s * 16807) % 2147483647;
    const x = s % 256;
    s = (s * 16807) % 2147483647;
    const y = s % 256;
    const v = 90 + (s % 75);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(x, y, 3, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.needsUpdate = true;
  return tex;
}

export function buildLivingWorldScene(
  initialWorld: LifeWorldState,
  glowTexture: THREE.Texture,
): LivingWorldSceneHandle {
  const group = new THREE.Group();
  group.name = 'LivingWorldBiosphere';

  const terrainGroup = new THREE.Group();
  const sanctuaryGroup = new THREE.Group();
  const beingsGroup = new THREE.Group();
  const skyGroup = new THREE.Group();
  group.add(terrainGroup, sanctuaryGroup, beingsGroup, skyGroup);

  const interactables: THREE.Object3D[] = [];
  const staticDisposables: Array<{ dispose: () => void }> = [];
  const dynamicTerrainDisposables: Array<{ dispose: () => void }> = [];

  const shadowTex = createContactShadowTexture();
  const terrainBumpTex = createTerrainDetailMap();
  staticDisposables.push(shadowTex, terrainBumpTex);

  // Shared materials for living beings
  const herbCoatMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e2e8d5'),
    roughness: 0.72,
    metalness: 0.05,
  });
  const herbHornMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fbbf24'),
    emissive: new THREE.Color('#d97706'),
    emissiveIntensity: 0.55,
    roughness: 0.25,
    metalness: 0.35,
  });
  const predCoatMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#312e59'),
    roughness: 0.62,
    metalness: 0.14,
  });
  const predEyeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fb7185'),
    emissive: new THREE.Color('#f43f5e'),
    emissiveIntensity: 1.5,
    roughness: 0.2,
  });
  const pollCoreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a7f3d0'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 1.4,
    roughness: 0.2,
  });
  const pollWingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#bae6fd'),
    emissive: new THREE.Color('#22d3ee'),
    emissiveIntensity: 0.65,
    transparent: true,
    opacity: 0.75,
    side: THREE.DoubleSide,
    roughness: 0.25,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  staticDisposables.push(
    herbCoatMat,
    herbHornMat,
    predCoatMat,
    predEyeMat,
    pollCoreMat,
    pollWingMat,
    shadowMat,
    hitMat,
  );

  // Shared geometries for composite articulated creature parts
  const herbBodyGeo = new THREE.CapsuleGeometry(0.32, 0.72, 6, 12);
  herbBodyGeo.rotateX(Math.PI / 2);
  const herbNeckGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.36, 8);
  herbNeckGeo.translate(0, 0.16, 0.06);
  const herbHeadGeo = new THREE.SphereGeometry(0.21, 12, 12);
  const herbLegGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.56, 8);
  herbLegGeo.translate(0, -0.28, 0); // Pivot cleanly at hip/shoulder socket
  const herbHornGeo = new THREE.ConeGeometry(0.055, 0.36, 6);
  const herbTailGeo = new THREE.ConeGeometry(0.07, 0.28, 6);
  herbTailGeo.rotateX(-Math.PI * 0.65);
  herbTailGeo.translate(0, 0.05, -0.14);

  const predBodyGeo = new THREE.CapsuleGeometry(0.29, 0.94, 6, 12);
  predBodyGeo.rotateX(Math.PI / 2);
  const predHeadGeo = new THREE.SphereGeometry(0.2, 10, 10);
  const predSnoutGeo = new THREE.ConeGeometry(0.16, 0.42, 6);
  predSnoutGeo.rotateX(Math.PI / 2);
  const predLegGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.58, 8);
  predLegGeo.translate(0, -0.29, 0); // Pivot at shoulder/hip
  const predCrestGeo = new THREE.ConeGeometry(0.075, 0.26, 5);
  const predTailGeo = new THREE.CylinderGeometry(0.03, 0.055, 0.68, 7);
  predTailGeo.rotateX(Math.PI * 0.44);
  predTailGeo.translate(0, 0.06, -0.34);

  const pollBodyGeo = new THREE.OctahedronGeometry(0.2, 0);
  pollBodyGeo.scale(0.85, 0.85, 1.45);
  const pollHeadGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const pollWingGeo = new THREE.PlaneGeometry(0.54, 0.32);
  pollWingGeo.translate(0.27, 0, 0); // Hinge at thorax center
  const pollHindWingGeo = new THREE.PlaneGeometry(0.38, 0.24);
  pollHindWingGeo.translate(0.19, 0, -0.14);
  const shadowDiscGeo = new THREE.CircleGeometry(0.7, 16);
  shadowDiscGeo.rotateX(-Math.PI / 2);
  const hitBoxGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);

  staticDisposables.push(
    herbBodyGeo,
    herbNeckGeo,
    herbHeadGeo,
    herbLegGeo,
    herbHornGeo,
    herbTailGeo,
    predBodyGeo,
    predHeadGeo,
    predSnoutGeo,
    predLegGeo,
    predCrestGeo,
    predTailGeo,
    pollBodyGeo,
    pollHeadGeo,
    pollWingGeo,
    pollHindWingGeo,
    shadowDiscGeo,
    hitBoxGeo,
  );

  // Selection highlight ring
  const selRingGeo = new THREE.TorusGeometry(0.95, 0.055, 10, 36);
  selRingGeo.rotateX(Math.PI / 2);
  const selRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#38bdf8'),
  });
  const selectionRing = new THREE.Mesh(selRingGeo, selRingMat);
  selectionRing.visible = false;
  group.add(selectionRing);
  staticDisposables.push(selRingGeo, selRingMat);

  // Expanding Gaia Heartbeat Pulse Ring
  const pulseRingGeo = new THREE.RingGeometry(0.97, 1.0, 72);
  pulseRingGeo.rotateX(-Math.PI / 2);
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#5eead4'),
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pulseRing = new THREE.Mesh(pulseRingGeo, pulseRingMat);
  pulseRing.visible = false;
  group.add(pulseRing);
  staticDisposables.push(pulseRingGeo, pulseRingMat);

  // Dynamic Consciousness / Mind-Link Filaments (zero-GC preallocated buffer)
  const linkPosArray = new Float32Array(MAX_LINK_SEGMENTS * 6);
  const linkColorArray = new Float32Array(MAX_LINK_SEGMENTS * 6);
  const linkGeo = new THREE.BufferGeometry();
  const linkPosAttr = new THREE.BufferAttribute(linkPosArray, 3);
  linkPosAttr.setUsage(THREE.DynamicDrawUsage);
  const linkColorAttr = new THREE.BufferAttribute(linkColorArray, 3);
  linkColorAttr.setUsage(THREE.DynamicDrawUsage);
  linkGeo.setAttribute('position', linkPosAttr);
  linkGeo.setAttribute('color', linkColorAttr);
  linkGeo.setDrawRange(0, 0);
  const linkMat = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const linkSegments = new THREE.LineSegments(linkGeo, linkMat);
  linkSegments.frustumCulled = false;
  group.add(linkSegments);
  staticDisposables.push(linkGeo, linkMat);

  // Celestial Sky: Orbiting Sun & Moon, Starfield, Drifting Cloud Clusters, Rising Bio-Spores
  const sunGeo = new THREE.SphereGeometry(2.8, 18, 18);
  const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#fde68a') });
  const sunOrb = new THREE.Mesh(sunGeo, sunMat);
  const sunGlowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#fbbf24'),
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sunHalo = new THREE.Sprite(sunGlowMat);
  sunHalo.scale.set(16, 16, 1);
  sunOrb.add(sunHalo);
  skyGroup.add(sunOrb);

  const moonGeo = new THREE.SphereGeometry(1.9, 16, 16);
  const moonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#e2e8f0') });
  const moonOrb = new THREE.Mesh(moonGeo, moonMat);
  const moonGlowMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#93c5fd'),
    transparent: true,
    opacity: 0.4,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const moonHalo = new THREE.Sprite(moonGlowMat);
  moonHalo.scale.set(11, 11, 1);
  moonOrb.add(moonHalo);
  skyGroup.add(moonOrb);
  staticDisposables.push(sunGeo, sunMat, sunGlowMat, moonGeo, moonMat, moonGlowMat);

  // Starfield sky dome (expanded for Earth-scale dual-island view)
  const starCount = 460;
  const starGeo = new THREE.BufferGeometry();
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.44;
    const rad = 340;
    starPos[i * 3] = 28 + Math.cos(theta) * Math.cos(phi) * rad;
    starPos[i * 3 + 1] = Math.sin(phi) * rad + 22;
    starPos[i * 3 + 2] = -6 + Math.sin(theta) * Math.cos(phi) * rad;
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: new THREE.Color('#e2e8f0'),
    size: 1.25,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  const starPoints = new THREE.Points(starGeo, starMat);
  skyGroup.add(starPoints);
  staticDisposables.push(starGeo, starMat);

  // Composite Drifting Clouds (high-altitude atmospheric layer above both islands)
  const cloudPuffGeo = new THREE.SphereGeometry(1.75, 10, 10);
  const cloudMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f1f5f9'),
    roughness: 0.95,
    metalness: 0.0,
    transparent: true,
    opacity: 0.44,
  });
  staticDisposables.push(cloudPuffGeo, cloudMat);

  const cloudClusters: Array<{
    group: THREE.Group;
    angle: number;
    radius: number;
    speed: number;
    alt: number;
  }> = [];
  for (let c = 0; c < 9; c++) {
    const cg = new THREE.Group();
    const offsets: Array<[number, number, number, number]> = [
      [0, 0, 0, 1.35],
      [-2.1, -0.3, 0.5, 1.0],
      [2.2, -0.2, -0.4, 1.05],
      [0.4, 0.65, 0.7, 0.85],
    ];
    for (const [ox, oy, oz, s] of offsets) {
      const puff = new THREE.Mesh(cloudPuffGeo, cloudMat);
      puff.position.set(ox, oy, oz);
      puff.scale.set(s * 1.45, s * 0.6, s);
      cg.add(puff);
    }
    const angle = (c / 9) * Math.PI * 2 + 0.35;
    const radius = 52 + (c % 3) * 18;
    const alt = 38 + (c % 4) * 3.8;
    cg.position.set(
      TERRAIN_CENTER_X + Math.cos(angle) * radius,
      alt,
      TERRAIN_CENTER_Z + Math.sin(angle) * radius,
    );
    skyGroup.add(cg);
    cloudClusters.push({
      group: cg,
      angle,
      radius,
      speed: 0.018 + (c % 3) * 0.007,
      alt,
    });
  }

  // Rising Biosphere / Noosphere Spores across both islands
  const sporeCount = 260;
  const sporeGeo = new THREE.BufferGeometry();
  const sporePos = new Float32Array(sporeCount * 3);
  for (let i = 0; i < sporeCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * 88;
    sporePos[i * 3] = TERRAIN_CENTER_X + Math.cos(a) * r;
    sporePos[i * 3 + 1] = 1.0 + Math.random() * 16;
    sporePos[i * 3 + 2] = TERRAIN_CENTER_Z + Math.sin(a) * r;
  }
  sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
  const sporeMat = new THREE.PointsMaterial({
    map: glowTexture,
    color: new THREE.Color('#6ee7b7'),
    size: 0.72,
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sporePoints = new THREE.Points(sporeGeo, sporeMat);
  group.add(sporePoints);
  staticDisposables.push(sporeGeo, sporeMat);

  // Rainfall streaks particle overlay spanning dual-island sky
  const rainCount = 1200;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = TERRAIN_CENTER_X + (Math.random() - 0.5) * 180;
    rainPos[i * 3 + 1] = Math.random() * 32;
    rainPos[i * 3 + 2] = TERRAIN_CENTER_Z + (Math.random() - 0.5) * 150;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: new THREE.Color('#7dd3fc'),
    size: 0.24,
    transparent: true,
    opacity: 0.55,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  group.add(rainPoints);
  staticDisposables.push(rainGeo, rainMat);

  // Dynamic terrain/flora, Gaia sanctuary & Mount Ignis Volcano references
  let treeInstanced: THREE.InstancedMesh | null = null;
  let canopyInstanced: THREE.InstancedMesh | null = null;
  let shrubInstanced: THREE.InstancedMesh | null = null;
  let treePatches: FloraPatch[] = [];
  let shrubPatches: FloraPatch[] = [];
  let waterMesh: THREE.Mesh | null = null;
  let heartCrystal: THREE.Mesh | null = null;
  let heartLight: THREE.PointLight | null = null;
  let lifeRingOuter: THREE.Mesh | null = null;
  let lifeRingInner: THREE.Mesh | null = null;
  let lifeRingMat: THREE.MeshStandardMaterial | null = null;
  let lifeVortexPoints: THREE.Points | null = null;
  let lifeVortexMat: THREE.PointsMaterial | null = null;
  let mycelialMat: THREE.MeshStandardMaterial | null = null;
  let sanctuaryCrownMat: THREE.MeshStandardMaterial | null = null;
  let volcanoMagmaMesh: THREE.Mesh | null = null;
  let volcanoMagmaMat: THREE.MeshStandardMaterial | null = null;
  let volcanoLavaMat: THREE.MeshStandardMaterial | null = null;
  let volcanoLight: THREE.PointLight | null = null;
  let volcanoGlowSprite: THREE.Sprite | null = null;
  let volcanoSmokePoints: THREE.Points | null = null;
  let volcanoSmokeGeo: THREE.BufferGeometry | null = null;
  let volcanoSmokeMat: THREE.PointsMaterial | null = null;
  let volcanoEmberPoints: THREE.Points | null = null;
  let volcanoEmberGeo: THREE.BufferGeometry | null = null;
  let volcanoEmberMat: THREE.PointsMaterial | null = null;
  const volcanoEmberVel = new Float32Array(VOLCANO_EMBER_COUNT * 3);
  let prevRealTime = 0;

  function rebuildTerrainAndFlora(
    seed: number,
    biomeId: BiomePresetId,
    flora: FloraPatch[],
    gaia: GaiaState,
  ) {
    // Clean old terrain/flora & sanctuary
    while (terrainGroup.children.length > 0) {
      terrainGroup.remove(terrainGroup.children[0]);
    }
    while (sanctuaryGroup.children.length > 0) {
      sanctuaryGroup.remove(sanctuaryGroup.children[0]);
    }
    while (dynamicTerrainDisposables.length > 0) {
      dynamicTerrainDisposables.pop()?.dispose();
    }

    const biome = BIOME_PRESETS[biomeId];

    // 1. Earth-Scale Dual-Island Displaced Terrain with Volcanic Basalt & Elevation Shading
    const size = 240;
    const segs = 128;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cLow = new THREE.Color(biome.groundLowHex);
    const cMid = new THREE.Color(biome.groundMidHex);
    const cHigh = new THREE.Color(biome.groundHighHex);
    const cAbyss = new THREE.Color('#0f2d42');

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const wx = vx + TERRAIN_CENTER_X;
      const wz = vz + TERRAIN_CENTER_Z;
      const h = terrainHeightAt(wx, wz, seed, biomeId);
      posAttr.setY(i, h);

      const rel = h - biome.waterLevel;
      if (rel < -0.5) {
        const tAbyss = Math.min(1, (-0.5 - rel) / 3.5);
        _tmpColor.copy(cLow).lerp(cAbyss, tAbyss);
      } else if (rel < 0.14) {
        _tmpColor.copy(cLow);
      } else if (rel < 0.85) {
        const t = Math.min(1, (rel - 0.14) / 0.71);
        _tmpColor.copy(cLow).lerp(cMid, t);
      } else if (rel < 2.2) {
        _tmpColor.copy(cMid);
      } else {
        const t = Math.min(1, (rel - 2.2) / 2.2);
        _tmpColor.copy(cMid).lerp(cHigh, t);
      }

      // Volcanic Island basalt, ash slope, and ember-lit caldera rim coloring
      const dv = Math.hypot(wx - gaia.volcanoX, wz - gaia.volcanoZ);
      if (dv < 21.5) {
        const rockWeight = Math.min(
          1,
          Math.max(0, (17.5 - dv) / 7.0) * 0.75 + Math.max(0, (rel - 3.0) / 5.5),
        );
        if (rockWeight > 0) {
          _tmpColor.lerp(_volcRockColor, Math.min(1, rockWeight));
        }
        if (dv < 7.2 && rel > 6.5) {
          const charWeight = Math.min(1, (7.2 - dv) / 3.2);
          _tmpColor.lerp(_volcCharColor, charWeight * 0.85);
          if (dv < 4.9) {
            const emberWeight = Math.min(1, (4.9 - dv) / 2.2);
            _tmpColor.lerp(_volcEmberColor, emberWeight * 0.75);
          }
        }
      }

      colors[i * 3] = _tmpColor.r;
      colors[i * 3 + 1] = _tmpColor.g;
      colors[i * 3 + 2] = _tmpColor.b;
    }

    terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    terrainGeo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      bumpMap: terrainBumpTex,
      bumpScale: 0.16,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.position.set(TERRAIN_CENTER_X, 0, TERRAIN_CENTER_Z);
    terrainMesh.receiveShadow = true;
    terrainGroup.add(terrainMesh);
    dynamicTerrainDisposables.push(terrainGeo, terrainMat);

    // 2. Vast Earth-Scale Planetary Ocean Horizon, Abyssal Seabed & Atmospheric Limb Glow
    const seabedGeo = new THREE.CircleGeometry(680, 64);
    seabedGeo.rotateX(-Math.PI / 2);
    const seabedMat = new THREE.MeshStandardMaterial({
      color: cAbyss,
      roughness: 0.95,
      metalness: 0.02,
    });
    const seabedMesh = new THREE.Mesh(seabedGeo, seabedMat);
    seabedMesh.position.set(TERRAIN_CENTER_X, -5.22, TERRAIN_CENTER_Z);
    terrainGroup.add(seabedMesh);

    const waterGeo = new THREE.CircleGeometry(680, 64);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(biome.waterHex),
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.84,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.set(TERRAIN_CENTER_X, biome.waterLevel, TERRAIN_CENTER_Z);
    terrainGroup.add(waterMesh);

    const horizonGeo = new THREE.TorusGeometry(275, 1.1, 10, 96);
    horizonGeo.rotateX(Math.PI / 2);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#38bdf8'),
      transparent: true,
      opacity: 0.14,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const horizonRing = new THREE.Mesh(horizonGeo, horizonMat);
    horizonRing.position.set(TERRAIN_CENTER_X, biome.waterLevel + 0.15, TERRAIN_CENTER_Z);
    terrainGroup.add(horizonRing);
    dynamicTerrainDisposables.push(
      seabedGeo,
      seabedMat,
      waterGeo,
      waterMat,
      horizonGeo,
      horizonMat,
    );

    // 3. Heart of Gaia Living Sanctuary (Composite Multi-part Landmark)
    const sx = gaia.sanctuaryX;
    const sy = gaia.sanctuaryY;
    const sz = gaia.sanctuaryZ;

    const sanctuaryRoot = new THREE.Group();
    sanctuaryRoot.position.set(sx, sy - 0.06, sz);

    const sacredBarkMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#4a3728'),
      roughness: 0.86,
      metalness: 0.06,
    });
    sanctuaryCrownMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(biome.foliageHex),
      emissive: new THREE.Color('#10b981'),
      emissiveIntensity: 0.35,
      roughness: 0.55,
      metalness: 0.08,
    });
    const crystalMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#a7f3d0'),
      emissive: new THREE.Color('#2dd4bf'),
      emissiveIntensity: 1.35,
      roughness: 0.15,
      metalness: 0.25,
    });

    const trunkGeo = new THREE.CylinderGeometry(0.45, 0.95, 5.4, 10);
    trunkGeo.translate(0, 2.7, 0);
    const trunkMesh = new THREE.Mesh(trunkGeo, sacredBarkMat);
    trunkMesh.castShadow = true;
    sanctuaryRoot.add(trunkMesh);

    // 5 Root buttresses flaring into the earth
    const rootGeo = new THREE.CylinderGeometry(0.12, 0.28, 2.4, 6);
    for (let r = 0; r < 5; r++) {
      const a = (r / 5) * Math.PI * 2;
      const rootBranch = new THREE.Mesh(rootGeo, sacredBarkMat);
      rootBranch.position.set(Math.cos(a) * 0.72, 0.55, Math.sin(a) * 0.72);
      rootBranch.rotation.z = -Math.cos(a) * 0.65;
      rootBranch.rotation.x = Math.sin(a) * 0.65;
      sanctuaryRoot.add(rootBranch);
    }

    // Layered sacred tree canopies
    const mainCanopyGeo = new THREE.IcosahedronGeometry(2.65, 2);
    const mainCanopy = new THREE.Mesh(mainCanopyGeo, sanctuaryCrownMat);
    mainCanopy.position.set(0, 5.9, 0);
    mainCanopy.scale.set(1.15, 0.78, 1.15);
    mainCanopy.castShadow = true;
    sanctuaryRoot.add(mainCanopy);

    const subCanopyGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const canopyOffsets: Array<[number, number, number]> = [
      [-1.7, 5.1, 0.9],
      [1.7, 5.2, -0.8],
      [0.2, 7.2, 0.1],
    ];
    for (const [cx, cy, cz] of canopyOffsets) {
      const sub = new THREE.Mesh(subCanopyGeo, sanctuaryCrownMat);
      sub.position.set(cx, cy, cz);
      sub.scale.set(1.05, 0.75, 1.05);
      sanctuaryRoot.add(sub);
    }

    // Floating Earth Heart Core & Power of Life Harmonic Rings inside the sanctuary
    const crystalGeo = new THREE.OctahedronGeometry(0.65, 0);
    heartCrystal = new THREE.Mesh(crystalGeo, crystalMat);
    heartCrystal.position.set(0, 3.85, 0);
    sanctuaryRoot.add(heartCrystal);

    lifeRingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#fde047'),
      emissive: new THREE.Color('#34d399'),
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
    });
    const lifeRingOuterGeo = new THREE.TorusGeometry(1.55, 0.048, 10, 48);
    lifeRingOuter = new THREE.Mesh(lifeRingOuterGeo, lifeRingMat);
    lifeRingOuter.position.set(0, 3.85, 0);
    sanctuaryRoot.add(lifeRingOuter);

    const lifeRingInnerGeo = new THREE.TorusGeometry(1.12, 0.036, 10, 42);
    lifeRingInner = new THREE.Mesh(lifeRingInnerGeo, lifeRingMat);
    lifeRingInner.position.set(0, 3.85, 0);
    sanctuaryRoot.add(lifeRingInner);

    // Spiraling Power of Life essence vortex around the Heart of Gaia
    const vortexCount = 96;
    const vortexPos = new Float32Array(vortexCount * 3);
    for (let v = 0; v < vortexCount; v++) {
      const angle = (v / vortexCount) * Math.PI * 6;
      const rad = 1.1 + (v % 7) * 0.35;
      vortexPos[v * 3] = Math.cos(angle) * rad;
      vortexPos[v * 3 + 1] = 0.6 + (v / vortexCount) * 6.8;
      vortexPos[v * 3 + 2] = Math.sin(angle) * rad;
    }
    const vortexGeo = new THREE.BufferGeometry();
    vortexGeo.setAttribute('position', new THREE.BufferAttribute(vortexPos, 3));
    lifeVortexMat = new THREE.PointsMaterial({
      map: glowTexture,
      color: new THREE.Color('#fde047'),
      size: 0.42,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    lifeVortexPoints = new THREE.Points(vortexGeo, lifeVortexMat);
    sanctuaryRoot.add(lifeVortexPoints);

    const heartHaloMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color('#34d399'),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const heartHalo = new THREE.Sprite(heartHaloMat);
    heartHalo.scale.set(5.4, 5.4, 1);
    heartCrystal.add(heartHalo);

    heartLight = new THREE.PointLight('#34d399', 2.6, 26, 1.6);
    heartLight.position.set(0, 4.2, 0);
    sanctuaryRoot.add(heartLight);

    sanctuaryGroup.add(sanctuaryRoot);
    dynamicTerrainDisposables.push(
      sacredBarkMat,
      sanctuaryCrownMat,
      crystalMat,
      trunkGeo,
      rootGeo,
      mainCanopyGeo,
      subCanopyGeo,
      crystalGeo,
      lifeRingMat,
      lifeRingOuterGeo,
      lifeRingInnerGeo,
      vortexGeo,
      lifeVortexMat,
      heartHaloMat,
    );

    // 4. Subterranean Mycelial / Ley-Line Roots connecting Heart of Gaia to Tree Groves
    treePatches = flora.filter((f) => f.kind === 'tree');
    shrubPatches = flora.filter((f) => f.kind === 'shrub');

    mycelialMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#2dd4bf'),
      emissive: new THREE.Color('#14b8a6'),
      emissiveIntensity: 0.95,
      roughness: 0.3,
      transparent: true,
      opacity: 0.72,
    });
    dynamicTerrainDisposables.push(mycelialMat);

    const connectedTrees = treePatches.slice(0, 14);
    for (let t = 0; t < connectedTrees.length; t++) {
      const tp = connectedTrees[t];
      const midX = (sx + tp.x) * 0.5 + ((t % 2 === 0 ? 1 : -1) * 1.4);
      const midZ = (sz + tp.z) * 0.5;
      const midY = Math.max(
        biome.waterLevel + 0.08,
        terrainHeightAt(midX, midZ, seed, biomeId) + 0.08,
      );
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(sx, sy + 0.14, sz),
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(tp.x, tp.y + 0.12, tp.z),
      ]);
      const tubeGeo = new THREE.TubeGeometry(curve, 14, 0.065, 5, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, mycelialMat);
      sanctuaryGroup.add(tubeMesh);
      dynamicTerrainDisposables.push(tubeGeo);
    }

    // 4b. Mount Ignis Live Volcanic Island Landmark (Magma Caldera, Lava Rivers, Smoke, Embers & Basalt Outcrops)
    const vx = gaia.volcanoX;
    const vz = gaia.volcanoZ;
    const magmaY = gaia.volcanoY + 2.4;

    const volcanoGroup = new THREE.Group();
    volcanoGroup.position.set(vx, 0, vz);

    const magmaGeo = new THREE.CircleGeometry(3.35, 28);
    magmaGeo.rotateX(-Math.PI / 2);
    volcanoMagmaMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff5a1f'),
      emissive: new THREE.Color('#ff6b1a'),
      emissiveIntensity: 2.1,
      roughness: 0.35,
      metalness: 0.1,
    });
    volcanoMagmaMesh = new THREE.Mesh(magmaGeo, volcanoMagmaMat);
    volcanoMagmaMesh.position.set(0, magmaY, 0);
    volcanoGroup.add(volcanoMagmaMesh);

    const volcGlowMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color('#ff7a29'),
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    volcanoGlowSprite = new THREE.Sprite(volcGlowMat);
    volcanoGlowSprite.position.set(0, magmaY + 2.1, 0);
    volcanoGlowSprite.scale.set(16, 12, 1);
    volcanoGroup.add(volcanoGlowSprite);

    volcanoLight = new THREE.PointLight('#ff6b2b', 3.5, 42, 1.5);
    volcanoLight.position.set(0, magmaY + 3.4, 0);
    volcanoGroup.add(volcanoLight);

    // 3 Glowing Lava Flow Streams cascading down the volcanic cone flanks
    volcanoLavaMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ff4500'),
      emissive: new THREE.Color('#ff5e14'),
      emissiveIntensity: 1.8,
      roughness: 0.4,
      metalness: 0.08,
    });
    dynamicTerrainDisposables.push(
      magmaGeo,
      volcanoMagmaMat,
      volcGlowMat,
      volcanoLavaMat,
    );

    const lavaAngles = [0.45, 2.55, 4.35];
    for (let sIdx = 0; sIdx < lavaAngles.length; sIdx++) {
      const baseAngle = lavaAngles[sIdx];
      const pts: THREE.Vector3[] = [];
      for (let step = 0; step <= 13; step++) {
        const t = step / 13;
        const rad = 3.2 + t * 11.4;
        const wiggle = Math.sin(t * Math.PI * 2.5 + sIdx * 1.4) * 0.24 * t;
        const a = baseAngle + wiggle;
        const lx = Math.cos(a) * rad;
        const lz = Math.sin(a) * rad;
        const ly = terrainHeightAt(vx + lx, vz + lz, seed, biomeId) + 0.14;
        pts.push(new THREE.Vector3(lx, ly, lz));
      }
      const lavaCurve = new THREE.CatmullRomCurve3(pts);
      const lavaGeo = new THREE.TubeGeometry(lavaCurve, 22, 0.26, 6, false);
      const lavaMesh = new THREE.Mesh(lavaGeo, volcanoLavaMat);
      volcanoGroup.add(lavaMesh);
      dynamicTerrainDisposables.push(lavaGeo);
    }

    // Volcanic Smoke Plume Particles rising from the crater
    volcanoSmokeGeo = new THREE.BufferGeometry();
    const smokePos = new Float32Array(VOLCANO_SMOKE_COUNT * 3);
    for (let i = 0; i < VOLCANO_SMOKE_COUNT; i++) {
      const frac = i / VOLCANO_SMOKE_COUNT;
      const a = i * 0.72;
      const spread = 0.6 + frac * 5.2;
      smokePos[i * 3] = Math.cos(a) * spread + frac * 2.4;
      smokePos[i * 3 + 1] = magmaY + 1.0 + frac * 22;
      smokePos[i * 3 + 2] = Math.sin(a) * spread;
    }
    volcanoSmokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    volcanoSmokeMat = new THREE.PointsMaterial({
      map: glowTexture,
      color: new THREE.Color('#94a3b8'),
      size: 2.7,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    volcanoSmokePoints = new THREE.Points(volcanoSmokeGeo, volcanoSmokeMat);
    volcanoGroup.add(volcanoSmokePoints);

    // Erupting Molten Lava Embers arcing out of the caldera
    volcanoEmberGeo = new THREE.BufferGeometry();
    const emberPos = new Float32Array(VOLCANO_EMBER_COUNT * 3);
    for (let i = 0; i < VOLCANO_EMBER_COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 2.2;
      emberPos[i * 3] = Math.cos(a) * r;
      emberPos[i * 3 + 1] = magmaY + Math.random() * 11;
      emberPos[i * 3 + 2] = Math.sin(a) * r;
      volcanoEmberVel[i * 3] = Math.cos(a) * (1.2 + Math.random() * 3.4);
      volcanoEmberVel[i * 3 + 1] = 6.5 + Math.random() * 9.5;
      volcanoEmberVel[i * 3 + 2] = Math.sin(a) * (1.2 + Math.random() * 3.4);
    }
    volcanoEmberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3));
    volcanoEmberMat = new THREE.PointsMaterial({
      map: glowTexture,
      color: new THREE.Color('#fbbf24'),
      size: 0.95,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    volcanoEmberPoints = new THREE.Points(volcanoEmberGeo, volcanoEmberMat);
    volcanoGroup.add(volcanoEmberPoints);
    dynamicTerrainDisposables.push(
      volcanoSmokeGeo,
      volcanoSmokeMat,
      volcanoEmberGeo,
      volcanoEmberMat,
    );

    // Instanced Jagged Basalt Rock Outcrops around Mount Ignis foothills
    const basaltCount = 24;
    const basaltGeo = new THREE.DodecahedronGeometry(0.95, 0);
    const basaltMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      roughness: 0.9,
      metalness: 0.08,
    });
    const basaltInst = new THREE.InstancedMesh(basaltGeo, basaltMat, basaltCount);
    basaltInst.castShadow = true;
    basaltInst.receiveShadow = true;
    for (let i = 0; i < basaltCount; i++) {
      const a = (i / basaltCount) * Math.PI * 2 + (i % 3) * 0.12;
      const rad = 6.8 + (i % 5) * 3.2;
      const rx = Math.cos(a) * rad;
      const rz = Math.sin(a) * rad;
      const ry = terrainHeightAt(vx + rx, vz + rz, seed, biomeId);
      _dummy.position.set(rx, ry + 0.15, rz);
      _dummy.rotation.set(i * 0.4, i * 1.1, i * 0.25);
      _dummy.scale.set(
        0.75 + (i % 4) * 0.28,
        0.55 + (i % 3) * 0.35,
        0.75 + ((i + 1) % 4) * 0.24,
      );
      _dummy.updateMatrix();
      basaltInst.setMatrixAt(i, _dummy.matrix);
      _tmpColor.set('#333945').offsetHSL(0, 0, ((i % 3) - 1) * 0.04);
      basaltInst.setColorAt(i, _tmpColor);
    }
    basaltInst.instanceMatrix.needsUpdate = true;
    if (basaltInst.instanceColor) basaltInst.instanceColor.needsUpdate = true;
    basaltInst.computeBoundingSphere();
    volcanoGroup.add(basaltInst);
    dynamicTerrainDisposables.push(basaltGeo, basaltMat);

    sanctuaryGroup.add(volcanoGroup);

    // 5. Instanced Trees & Food Shrubs
    if (treePatches.length > 0) {
      const trunkGeoInst = new THREE.CylinderGeometry(0.14, 0.24, 2.0, 7);
      trunkGeoInst.translate(0, 1.0, 0);
      const canopyGeoInst = new THREE.IcosahedronGeometry(1.15, 1);
      canopyGeoInst.translate(0, 2.55, 0);

      const trunkMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#5c4033'),
        roughness: 0.92,
        metalness: 0.02,
      });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        roughness: 0.78,
        metalness: 0.04,
      });

      treeInstanced = new THREE.InstancedMesh(
        trunkGeoInst,
        trunkMat,
        treePatches.length,
      );
      canopyInstanced = new THREE.InstancedMesh(
        canopyGeoInst,
        canopyMat,
        treePatches.length,
      );
      treeInstanced.castShadow = true;
      canopyInstanced.castShadow = true;

      const baseFolColor = new THREE.Color(biome.foliageHex);
      treePatches.forEach((p, idx) => {
        _dummy.position.set(p.x, p.y - 0.08, p.z);
        _dummy.rotation.set(0, idx * 1.1, 0);
        _dummy.scale.setScalar(p.scale);
        _dummy.updateMatrix();
        treeInstanced!.setMatrixAt(idx, _dummy.matrix);
        canopyInstanced!.setMatrixAt(idx, _dummy.matrix);

        _tmpColor
          .copy(baseFolColor)
          .offsetHSL(((idx % 5) - 2) * 0.015, 0, ((idx % 3) - 1) * 0.04);
        canopyInstanced!.setColorAt(idx, _tmpColor);
      });
      treeInstanced.instanceMatrix.needsUpdate = true;
      canopyInstanced.instanceMatrix.needsUpdate = true;
      if (canopyInstanced.instanceColor) canopyInstanced.instanceColor.needsUpdate = true;
      treeInstanced.computeBoundingSphere();
      canopyInstanced.computeBoundingSphere();

      terrainGroup.add(treeInstanced, canopyInstanced);
      dynamicTerrainDisposables.push(trunkGeoInst, canopyGeoInst, trunkMat, canopyMat);
    }

    if (shrubPatches.length > 0) {
      const shrubGeo = new THREE.DodecahedronGeometry(0.58, 1);
      shrubGeo.translate(0, 0.35, 0);
      const shrubMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        emissive: new THREE.Color('#14532d'),
        emissiveIntensity: 0.45,
        roughness: 0.65,
      });
      shrubInstanced = new THREE.InstancedMesh(
        shrubGeo,
        shrubMat,
        shrubPatches.length,
      );
      const shrubColor = new THREE.Color('#4ade80');
      shrubPatches.forEach((p, idx) => {
        _dummy.position.set(p.x, p.y - 0.05, p.z);
        _dummy.rotation.set(0, idx * 0.7, 0);
        _dummy.scale.setScalar(p.scale * (0.35 + (p.nutrition / 100) * 0.75));
        _dummy.updateMatrix();
        shrubInstanced!.setMatrixAt(idx, _dummy.matrix);
        _tmpColor.copy(shrubColor).offsetHSL(0, 0, ((idx % 4) - 1.5) * 0.05);
        shrubInstanced!.setColorAt(idx, _tmpColor);
      });
      shrubInstanced.instanceMatrix.needsUpdate = true;
      if (shrubInstanced.instanceColor) shrubInstanced.instanceColor.needsUpdate = true;
      shrubInstanced.computeBoundingSphere();
      terrainGroup.add(shrubInstanced);
      dynamicTerrainDisposables.push(shrubGeo, shrubMat);
    }
  }

  // Living Being Rig Pool
  const rigMap = new Map<string, BeingRig>();

  function createBeingRig(b: LivingBeing, idx: number): BeingRig {
    const root = new THREE.Group();
    const bodyGroup = new THREE.Group();
    const headGroup = new THREE.Group();
    let tailGroup: THREE.Group | null = null;
    const legs: THREE.Group[] = [];
    const wings: THREE.Group[] = [];
    let auraSprite: THREE.Sprite | null = null;

    root.add(bodyGroup);

    const hitProxy = new THREE.Mesh(hitBoxGeo, hitMat);
    hitProxy.position.y = 0.65;
    hitProxy.userData.beingId = b.id;
    root.add(hitProxy);
    interactables.push(hitProxy);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color('#5eead4'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const awarenessHalo = new THREE.Sprite(haloMat);
    awarenessHalo.position.set(0, b.species === 'pollinator' ? 0.3 : 1.45, 0);
    awarenessHalo.scale.set(1.4, 1.4, 1);
    root.add(awarenessHalo);

    if (b.species === 'herbivore') {
      bodyGroup.position.set(0, 0.62, 0);

      const torso = new THREE.Mesh(herbBodyGeo, herbCoatMat);
      torso.castShadow = true;
      bodyGroup.add(torso);

      // Articulated neck + head + horns pivoted at shoulder socket
      headGroup.position.set(0, 0.12, 0.36);
      const neck = new THREE.Mesh(herbNeckGeo, herbCoatMat);
      const head = new THREE.Mesh(herbHeadGeo, herbCoatMat);
      head.position.set(0, 0.34, 0.14);
      const hornL = new THREE.Mesh(herbHornGeo, herbHornMat);
      hornL.position.set(-0.09, 0.6, 0.11);
      hornL.rotation.z = 0.25;
      const hornR = new THREE.Mesh(herbHornGeo, herbHornMat);
      hornR.position.set(0.09, 0.6, 0.11);
      hornR.rotation.z = -0.25;
      headGroup.add(neck, head, hornL, hornR);
      bodyGroup.add(headGroup);

      // Articulated tail pivoted at rump
      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.08, -0.45);
      const tailMesh = new THREE.Mesh(herbTailGeo, herbCoatMat);
      tailGroup.add(tailMesh);
      bodyGroup.add(tailGroup);

      // Hip/shoulder-pivoted legs
      const legOffsets: Array<[number, number]> = [
        [-0.18, 0.28],
        [0.18, 0.28],
        [-0.18, -0.28],
        [0.18, -0.28],
      ];
      for (const [lx, lz] of legOffsets) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, -0.06, lz);
        const legMesh = new THREE.Mesh(herbLegGeo, herbCoatMat);
        legMesh.castShadow = true;
        legPivot.add(legMesh);
        bodyGroup.add(legPivot);
        legs.push(legPivot);
      }

      const shadow = new THREE.Mesh(shadowDiscGeo, shadowMat);
      shadow.position.y = 0.02;
      root.add(shadow);
    } else if (b.species === 'predator') {
      bodyGroup.position.set(0, 0.62, 0);

      const torso = new THREE.Mesh(predBodyGeo, predCoatMat);
      torso.castShadow = true;
      bodyGroup.add(torso);

      // Articulated head + snout + luminous eyes/crest
      headGroup.position.set(0, 0.12, 0.44);
      const head = new THREE.Mesh(predHeadGeo, predCoatMat);
      head.position.set(0, 0.05, 0.08);
      const snout = new THREE.Mesh(predSnoutGeo, predCoatMat);
      snout.position.set(0, 0.03, 0.26);
      const crest = new THREE.Mesh(predCrestGeo, predEyeMat);
      crest.position.set(0, 0.24, 0.04);
      headGroup.add(head, snout, crest);
      bodyGroup.add(headGroup);

      // Long sweeping tail pivoted at rump
      tailGroup = new THREE.Group();
      tailGroup.position.set(0, 0.06, -0.52);
      const tailMesh = new THREE.Mesh(predTailGeo, predCoatMat);
      tailGroup.add(tailMesh);
      bodyGroup.add(tailGroup);

      const legOffsets: Array<[number, number]> = [
        [-0.2, 0.34],
        [0.2, 0.34],
        [-0.2, -0.34],
        [0.2, -0.34],
      ];
      for (const [lx, lz] of legOffsets) {
        const legPivot = new THREE.Group();
        legPivot.position.set(lx, -0.04, lz);
        const legMesh = new THREE.Mesh(predLegGeo, predCoatMat);
        legMesh.castShadow = true;
        legPivot.add(legMesh);
        bodyGroup.add(legPivot);
        legs.push(legPivot);
      }

      const shadow = new THREE.Mesh(shadowDiscGeo, shadowMat);
      shadow.position.y = 0.02;
      root.add(shadow);
    } else {
      const torso = new THREE.Mesh(pollBodyGeo, pollCoreMat);
      bodyGroup.add(torso);

      headGroup.position.set(0, 0.04, 0.26);
      const head = new THREE.Mesh(pollHeadGeo, pollCoreMat);
      headGroup.add(head);
      bodyGroup.add(headGroup);

      // Twin articulated forewing + hindwing pairs hinged at body center
      const wingForeL = new THREE.Group();
      wingForeL.position.set(-0.06, 0.06, 0.05);
      const wingForeLMesh = new THREE.Mesh(pollWingGeo, pollWingMat);
      wingForeLMesh.rotation.y = Math.PI;
      wingForeL.add(wingForeLMesh);

      const wingForeR = new THREE.Group();
      wingForeR.position.set(0.06, 0.06, 0.05);
      wingForeR.add(new THREE.Mesh(pollWingGeo, pollWingMat));

      const wingHindL = new THREE.Group();
      wingHindL.position.set(-0.05, 0.03, -0.06);
      const wingHindLMesh = new THREE.Mesh(pollHindWingGeo, pollWingMat);
      wingHindLMesh.rotation.y = Math.PI;
      wingHindL.add(wingHindLMesh);

      const wingHindR = new THREE.Group();
      wingHindR.position.set(0.05, 0.03, -0.06);
      wingHindR.add(new THREE.Mesh(pollHindWingGeo, pollWingMat));

      bodyGroup.add(wingForeL, wingForeR, wingHindL, wingHindR);
      wings.push(wingForeL, wingForeR, wingHindL, wingHindR);

      const auraMat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: new THREE.Color('#38bdf8'),
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      auraSprite = new THREE.Sprite(auraMat);
      auraSprite.scale.set(1.85, 1.85, 1);
      bodyGroup.add(auraSprite);
    }

    beingsGroup.add(root);
    return {
      id: b.id,
      species: b.species,
      root,
      bodyGroup,
      headGroup,
      tailGroup,
      legs,
      wings,
      auraSprite,
      awarenessHalo,
      hitProxy,
      phase: idx * 0.85,
      animCycle: idx * 0.85,
      prevHeading: b.heading,
    };
  }

  rebuildTerrainAndFlora(
    initialWorld.controls.seed,
    initialWorld.controls.biome,
    initialWorld.flora,
    initialWorld.gaia,
  );

  return {
    group,
    interactables,
    rebuildTerrainAndFlora,
    syncWorld(world, selectedId, realTime) {
      const dayAngle = world.controls.timeOfDay * Math.PI * 2;
      const daylight = Math.max(0.15, Math.sin(dayAngle) * 0.5 + 0.55);

      // 1. Update Sun, Moon, Stars & Drifting Clouds
      sunOrb.position.set(
        TERRAIN_CENTER_X + Math.cos(dayAngle) * 145,
        Math.sin(dayAngle) * 95 + 14,
        -55,
      );
      sunOrb.visible = sunOrb.position.y > -6;

      moonOrb.position.set(
        TERRAIN_CENTER_X - Math.cos(dayAngle) * 145,
        -Math.sin(dayAngle) * 95 + 14,
        45,
      );
      moonOrb.visible = moonOrb.position.y > -6;

      starMat.opacity = Math.max(0.05, (1 - daylight) * 0.85);
      cloudMat.opacity = 0.28 + daylight * 0.35;
      for (let c = 0; c < cloudClusters.length; c++) {
        const cl = cloudClusters[c];
        const a = cl.angle + realTime * cl.speed;
        cl.group.position.set(
          TERRAIN_CENTER_X + Math.cos(a) * cl.radius,
          cl.alt + Math.sin(realTime * 0.4 + c) * 0.6,
          TERRAIN_CENTER_Z + Math.sin(a) * cl.radius,
        );
        cl.group.rotation.y = -a;
      }

      const dtReal = Math.min(0.1, Math.max(0.001, realTime - prevRealTime));
      prevRealTime = realTime;

      // 2. Heart of Gaia Crystal, Power of Life Rings & Mycelial Pulse
      const gaia = world.gaia;
      const lifeRatio = Math.max(0, Math.min(1, gaia.powerOfLife / 100));
      if (heartCrystal) {
        heartCrystal.rotation.y = realTime * (0.9 + lifeRatio * 0.9);
        heartCrystal.position.y = 3.85 + Math.sin(realTime * 1.8) * 0.25;
        const pulseScale = 1 + lifeRatio * 0.16 + gaia.pulseEnergy * 0.28;
        heartCrystal.scale.setScalar(pulseScale);
      }
      if (lifeRingOuter && lifeRingInner && lifeRingMat) {
        const ringSpin = 0.5 + lifeRatio * 1.3;
        lifeRingOuter.rotation.x = Math.PI * 0.34 + Math.sin(realTime * 0.7) * 0.18;
        lifeRingOuter.rotation.y = realTime * ringSpin;
        lifeRingInner.rotation.x = -Math.PI * 0.28 + Math.cos(realTime * 0.85) * 0.22;
        lifeRingInner.rotation.z = -realTime * ringSpin * 1.35;
        const ringScale = 0.78 + lifeRatio * 0.34 + gaia.pulseEnergy * 0.18;
        lifeRingOuter.scale.setScalar(ringScale);
        lifeRingInner.scale.setScalar(ringScale);
        lifeRingMat.emissiveIntensity = 0.55 + lifeRatio * 1.35 + gaia.pulseEnergy * 0.9;
        lifeRingMat.opacity = 0.35 + lifeRatio * 0.55;
      }
      if (lifeVortexPoints && lifeVortexMat) {
        lifeVortexPoints.rotation.y = realTime * (0.45 + lifeRatio * 0.85);
        lifeVortexPoints.position.y = Math.sin(realTime * 1.4) * 0.25;
        lifeVortexMat.opacity =
          (world.controls.autoManage ? 0.38 : 0.16) + lifeRatio * 0.52;
        lifeVortexMat.size = 0.32 + lifeRatio * 0.25;
      }
      if (heartLight) {
        heartLight.intensity =
          1.8 +
          (gaia.biosphereAwareness / 100) * 1.4 +
          lifeRatio * 1.2 +
          gaia.pulseEnergy * 2.4;
      }
      if (mycelialMat) {
        const flowGlow =
          0.55 +
          (gaia.mycelialFlow / 100) * 0.75 +
          lifeRatio * 0.45 +
          Math.sin(realTime * 2.4) * 0.2 +
          gaia.pulseEnergy * 1.4;
        mycelialMat.emissiveIntensity = flowGlow;
      }
      if (sanctuaryCrownMat) {
        sanctuaryCrownMat.emissiveIntensity =
          0.25 + (gaia.harmonyIndex / 100) * 0.45 + gaia.pulseEnergy * 0.5;
      }

      // Expanding Gaia Heartbeat Pulse Ring
      if (gaia.pulseEnergy > 0.03) {
        pulseRing.visible = true;
        pulseRing.position.set(
          gaia.sanctuaryX,
          gaia.sanctuaryY + 0.35,
          gaia.sanctuaryZ,
        );
        const r = Math.max(0.8, gaia.pulseRadius);
        pulseRing.scale.set(r, r, 1);
        pulseRingMat.opacity = Math.min(0.75, gaia.pulseEnergy * 0.72);
      } else {
        pulseRing.visible = false;
      }

      // 2b. Mount Ignis Live Volcano Magma, Lava Rivers, Smoke Plume & Erupting Embers
      const erupt = Math.max(0, Math.min(1.5, gaia.eruptionEnergy));
      const actNorm = Math.max(0, Math.min(1, gaia.volcanoActivity / 100));
      const magmaBaseY = gaia.volcanoY + 2.4;
      const isVolcanoPaused = world.controls.paused || world.controls.simSpeed <= 0;

      if (volcanoMagmaMesh && volcanoMagmaMat) {
        volcanoMagmaMesh.position.y =
          magmaBaseY + erupt * 0.85 + Math.sin(realTime * 3.1) * 0.14;
        volcanoMagmaMat.emissiveIntensity =
          1.4 + actNorm * 1.1 + erupt * 2.2 + Math.sin(realTime * 4.5) * 0.25;
      }
      if (volcanoLavaMat) {
        volcanoLavaMat.emissiveIntensity =
          0.95 + actNorm * 1.1 + erupt * 2.1 + Math.sin(realTime * 3.8) * 0.22;
      }
      if (volcanoLight) {
        volcanoLight.intensity = 2.4 + actNorm * 2.5 + erupt * 6.5;
      }
      if (volcanoGlowSprite) {
        const gm = volcanoGlowSprite.material as THREE.SpriteMaterial;
        gm.opacity = Math.min(0.95, 0.42 + actNorm * 0.25 + erupt * 0.42);
        const gs = 14 + erupt * 10;
        volcanoGlowSprite.scale.set(gs, gs * 0.78, 1);
      }

      if (volcanoSmokeGeo && volcanoSmokeMat && !isVolcanoPaused) {
        const smAttr = volcanoSmokeGeo.attributes.position as THREE.BufferAttribute;
        const riseRate = (3.4 + erupt * 5.2) * dtReal;
        for (let i = 0; i < VOLCANO_SMOKE_COUNT; i++) {
          let sy = smAttr.getY(i) + riseRate;
          let sx = smAttr.getX(i) + Math.sin(realTime * 0.9 + i) * 0.015 + 0.012;
          let sz = smAttr.getZ(i) + Math.cos(realTime * 0.8 + i) * 0.014;
          if (sy > magmaBaseY + 26) {
            const a = i * 0.72 + realTime;
            sx = Math.cos(a) * 1.2;
            sy = magmaBaseY + 1.0 + Math.random() * 1.5;
            sz = Math.sin(a) * 1.2;
          }
          smAttr.setXYZ(i, sx, sy, sz);
        }
        smAttr.needsUpdate = true;
        volcanoSmokeMat.opacity = 0.24 + actNorm * 0.16 + erupt * 0.2;
      }

      if (volcanoEmberGeo && volcanoEmberMat && !isVolcanoPaused) {
        const emAttr = volcanoEmberGeo.attributes.position as THREE.BufferAttribute;
        const dtSim = dtReal * Math.max(0.5, world.controls.simSpeed);
        const launchBoost = 0.65 + erupt * 1.35;
        for (let i = 0; i < VOLCANO_EMBER_COUNT; i++) {
          let ex = emAttr.getX(i) + volcanoEmberVel[i * 3] * dtSim;
          let ey = emAttr.getY(i) + volcanoEmberVel[i * 3 + 1] * dtSim;
          let ez = emAttr.getZ(i) + volcanoEmberVel[i * 3 + 2] * dtSim;
          volcanoEmberVel[i * 3 + 1] -= 9.2 * dtSim;

          if (ey < magmaBaseY + 0.2) {
            const a = Math.random() * Math.PI * 2;
            const r = Math.random() * 2.1;
            ex = Math.cos(a) * r;
            ey = magmaBaseY + 0.5;
            ez = Math.sin(a) * r;
            volcanoEmberVel[i * 3] = Math.cos(a) * (1.2 + Math.random() * 3.8) * launchBoost;
            volcanoEmberVel[i * 3 + 1] = (5.8 + Math.random() * 10.5) * launchBoost;
            volcanoEmberVel[i * 3 + 2] = Math.sin(a) * (1.2 + Math.random() * 3.8) * launchBoost;
          }
          emAttr.setXYZ(i, ex, ey, ez);
        }
        emAttr.needsUpdate = true;
        volcanoEmberMat.opacity = Math.min(1, 0.52 + erupt * 0.48);
        volcanoEmberMat.size = 0.78 + erupt * 0.55;
      }

      // 3. Rising Bioluminescent Spores
      const spAttr = sporeGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < sporeCount; i++) {
        let sy = spAttr.getY(i) + 0.022;
        if (sy > 17) sy = 0.8;
        spAttr.setY(i, sy);
      }
      spAttr.needsUpdate = true;
      sporeMat.opacity =
        0.22 +
        (1 - daylight) * 0.42 +
        (gaia.biosphereAwareness / 100) * 0.2 +
        gaia.pulseEnergy * 0.25;

      // 4. Update Mind-Link, Symbiosis & Power of Life Conduits
      const linkCount = Math.min(MAX_LINK_SEGMENTS, gaia.links.length);
      for (let i = 0; i < linkCount; i++) {
        const lk = gaia.links[i];
        const base = i * 6;
        linkPosArray[base] = lk.fromX;
        linkPosArray[base + 1] = lk.fromY;
        linkPosArray[base + 2] = lk.fromZ;
        linkPosArray[base + 3] = lk.toX;
        linkPosArray[base + 4] = lk.toY;
        linkPosArray[base + 5] = lk.toZ;

        if (lk.kind === 'life') {
          _tmpColor.set('#fde047');
        } else if (lk.kind === 'warning') {
          _tmpColor.set('#fbbf24');
        } else if (lk.kind === 'symbiosis') {
          _tmpColor.set('#38bdf8');
        } else if (lk.kind === 'gaia') {
          _tmpColor.set('#a78bfa');
        } else {
          _tmpColor.set('#34d399');
        }
        linkColorArray[base] = _tmpColor.r;
        linkColorArray[base + 1] = _tmpColor.g;
        linkColorArray[base + 2] = _tmpColor.b;
        linkColorArray[base + 3] = _tmpColor.r;
        linkColorArray[base + 4] = _tmpColor.g;
        linkColorArray[base + 5] = _tmpColor.b;
      }
      linkPosAttr.needsUpdate = true;
      linkColorAttr.needsUpdate = true;
      linkGeo.setDrawRange(0, linkCount * 2);

      // 5. Update food shrub scales dynamically as they are grazed & regrown
      if (shrubInstanced && shrubPatches.length > 0) {
        for (let i = 0; i < shrubPatches.length; i++) {
          const p = shrubPatches[i];
          _dummy.position.set(p.x, p.y - 0.05, p.z);
          _dummy.rotation.set(0, i * 0.7, 0);
          _dummy.scale.setScalar(p.scale * (0.35 + (p.nutrition / 100) * 0.75));
          _dummy.updateMatrix();
          shrubInstanced.setMatrixAt(i, _dummy.matrix);
        }
        shrubInstanced.instanceMatrix.needsUpdate = true;
      }

      if (waterMesh) {
        waterMesh.position.y =
          BIOME_PRESETS[world.controls.biome].waterLevel +
          Math.sin(realTime * 1.4) * 0.03;
      }

      // 6. Rainfall particles
      const showRain = world.controls.rainfall > 1.25;
      rainPoints.visible = showRain;
      if (showRain) {
        const pos = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let ry = pos.getY(i) - 0.42;
          if (ry < 0) ry = 32;
          pos.setY(i, ry);
        }
        pos.needsUpdate = true;
      }

      // 7. Sync living beings with articulated 3D animations
      const activeIds = new Set<string>();
      let selectedBeing: LivingBeing | null = null;
      const isPaused = world.controls.paused || world.controls.simSpeed <= 0;

      for (let i = 0; i < world.beings.length; i++) {
        const b = world.beings[i];
        activeIds.add(b.id);
        if (b.id === selectedId) selectedBeing = b;

        let rig = rigMap.get(b.id);
        if (!rig) {
          rig = createBeingRig(b, i);
          rigMap.set(b.id, rig);
        }

        const speed = Math.hypot(b.vx, b.vz);
        const speedNorm = Math.min(1.6, speed / Math.max(0.5, b.speedTrait));
        if (!isPaused) {
          rig.animCycle += dtReal * (1.8 + speed * 2.1) * Math.max(0.5, world.controls.simSpeed);
        }

        let headingDelta = b.heading - rig.prevHeading;
        while (headingDelta > Math.PI) headingDelta -= Math.PI * 2;
        while (headingDelta < -Math.PI) headingDelta += Math.PI * 2;
        rig.prevHeading = b.heading;

        rig.root.position.set(b.x, b.y, b.z);
        rig.root.rotation.y = Math.PI / 2 - b.heading;
        rig.root.scale.setScalar(b.sizeTrait);

        // Awareness halo visibility & tint
        const haloMat = rig.awarenessHalo.material as THREE.SpriteMaterial;
        const awakened =
          b.mood === 'Awakened' ||
          b.state === 'Communing' ||
          b.awareness >= 68;
        if (b.mood === 'Alert') {
          haloMat.color.set('#fbbf24');
          haloMat.opacity = 0.45;
        } else if (awakened) {
          haloMat.color.set(b.state === 'Communing' ? '#a78bfa' : '#5eead4');
          haloMat.opacity = 0.42 + Math.sin(realTime * 3.0 + rig.phase) * 0.12;
        } else if (b.mood === 'Bonded') {
          haloMat.color.set('#34d399');
          haloMat.opacity = 0.25;
        } else {
          haloMat.opacity = 0;
        }

        if (b.species === 'herbivore') {
          const isGrazing =
            (b.state === 'Foraging' || b.state === 'Seeking Water') &&
            speedNorm < 0.35;
          const isFleeing = b.state === 'Fleeing';
          const isResting = b.state === 'Resting';

          const hopAmp = isFleeing
            ? 0.16
            : isGrazing || isResting
              ? 0.015
              : 0.055 * speedNorm;
          const strideAmp = isGrazing || isResting ? 0.12 : 0.48 * speedNorm;
          const stride = Math.sin(rig.animCycle) * strideAmp;

          rig.bodyGroup.position.y =
            0.62 +
            (isFleeing || speedNorm > 0.35
              ? Math.abs(Math.sin(rig.animCycle)) * hopAmp
              : Math.sin(realTime * 2.2 + rig.phase) * 0.025);
          rig.bodyGroup.rotation.x = isFleeing
            ? Math.sin(rig.animCycle) * 0.12
            : 0;
          rig.bodyGroup.rotation.z = Math.max(-0.22, Math.min(0.22, -headingDelta * 1.4));

          // Articulated head/neck: dips to graze or drink, lifts alertly when fleeing
          if (isGrazing) {
            rig.headGroup.rotation.x = 0.72 + Math.sin(realTime * 5.2 + rig.phase) * 0.14;
            rig.headGroup.rotation.y = Math.sin(realTime * 2.1 + rig.phase) * 0.12;
          } else if (isFleeing) {
            rig.headGroup.rotation.x = -0.22;
            rig.headGroup.rotation.y = Math.sin(realTime * 7.0 + rig.phase) * 0.08;
          } else if (b.state === 'Communing' || b.state === 'Bonding') {
            rig.headGroup.rotation.x = 0.08 + Math.sin(realTime * 1.8 + rig.phase) * 0.1;
            rig.headGroup.rotation.y = Math.sin(realTime * 1.4 + rig.phase) * 0.25;
          } else {
            rig.headGroup.rotation.x = Math.sin(rig.animCycle) * 0.08;
            rig.headGroup.rotation.y = Math.sin(realTime * 1.2 + rig.phase) * 0.1;
          }

          if (rig.tailGroup) {
            const wagSpeed = b.state === 'Bonding' || b.state === 'Communing' ? 7.5 : 3.0;
            rig.tailGroup.rotation.y = Math.sin(realTime * wagSpeed + rig.phase) * 0.38;
          }

          if (rig.legs.length === 4) {
            // Diagonal / bounding trot gait
            rig.legs[0].rotation.x = stride;
            rig.legs[1].rotation.x = isFleeing ? stride * 0.85 : -stride;
            rig.legs[2].rotation.x = isFleeing ? -stride : -stride;
            rig.legs[3].rotation.x = isFleeing ? -stride * 0.85 : stride;
          }
        } else if (b.species === 'predator') {
          const isHunting = b.state === 'Hunting';
          const isDrinking = b.state === 'Seeking Water' && speedNorm < 0.35;
          const isResting = b.state === 'Resting';

          const crouchY = isHunting ? 0.54 : isResting ? 0.52 : 0.62;
          const strideAmp = isDrinking || isResting ? 0.1 : (isHunting ? 0.58 : 0.44) * speedNorm;
          const stride = Math.sin(rig.animCycle * (isHunting ? 1.15 : 1.0)) * strideAmp;

          rig.bodyGroup.position.y =
            crouchY +
            (isHunting
              ? Math.abs(Math.sin(rig.animCycle * 1.15)) * 0.11
              : Math.sin(realTime * 2.0 + rig.phase) * 0.025);
          rig.bodyGroup.rotation.x = isHunting ? 0.13 + Math.sin(rig.animCycle) * 0.07 : 0;
          rig.bodyGroup.rotation.z = Math.max(-0.26, Math.min(0.26, -headingDelta * 1.6));

          if (isDrinking) {
            rig.headGroup.rotation.x = 0.65 + Math.sin(realTime * 4.8 + rig.phase) * 0.12;
          } else if (isHunting) {
            rig.headGroup.rotation.x = -0.14;
            rig.headGroup.rotation.y = 0;
          } else if (b.state === 'Communing') {
            rig.headGroup.rotation.x = 0.22 + Math.sin(realTime * 1.6 + rig.phase) * 0.08;
            rig.headGroup.rotation.y = Math.sin(realTime * 1.1 + rig.phase) * 0.18;
          } else {
            rig.headGroup.rotation.x = Math.sin(realTime * 1.8 + rig.phase) * 0.06;
            rig.headGroup.rotation.y = Math.sin(realTime * 1.3 + rig.phase) * 0.16;
          }

          if (rig.tailGroup) {
            const sweepSpeed = isHunting ? 5.5 : 2.2;
            rig.tailGroup.rotation.y = Math.sin(realTime * sweepSpeed + rig.phase) * 0.45;
            rig.tailGroup.rotation.x = isHunting ? -0.18 : 0.12;
          }

          if (rig.legs.length === 4) {
            rig.legs[0].rotation.x = stride;
            rig.legs[1].rotation.x = isHunting ? stride * 0.9 : -stride;
            rig.legs[2].rotation.x = -stride;
            rig.legs[3].rotation.x = isHunting ? -stride * 0.9 : stride;
          }
        } else {
          // Pollinators: dynamic wing flutter + turn banking + glowing aura
          const isCommuning = b.state === 'Communing';
          const flapSpeed = isCommuning ? 10.5 : 20.0 + speedNorm * 6.0;
          const foreFlap = Math.sin(realTime * flapSpeed + rig.phase) * 0.78;
          const hindFlap = Math.sin(realTime * flapSpeed + rig.phase - 0.55) * 0.62;

          rig.bodyGroup.position.y = Math.sin(realTime * 3.4 + rig.phase) * 0.14;
          rig.bodyGroup.rotation.x = 0.18 * speedNorm;
          rig.bodyGroup.rotation.z = Math.max(-0.42, Math.min(0.42, -headingDelta * 2.4));

          if (rig.wings.length >= 4) {
            rig.wings[0].rotation.z = -foreFlap;
            rig.wings[1].rotation.z = foreFlap;
            rig.wings[2].rotation.z = -hindFlap;
            rig.wings[3].rotation.z = hindFlap;
          }
          if (rig.auraSprite) {
            const auraMat = rig.auraSprite.material as THREE.SpriteMaterial;
            const pulse = 0.35 + (b.awareness / 100) * 0.35 + lifeRatio * 0.2;
            auraMat.opacity = pulse + Math.sin(realTime * 4.5 + rig.phase) * 0.1;
            const s = 1.65 + lifeRatio * 0.55;
            rig.auraSprite.scale.set(s, s, 1);
          }
        }
      }

      // Remove dead beings cleanly
      for (const [id, rig] of rigMap.entries()) {
        if (!activeIds.has(id)) {
          beingsGroup.remove(rig.root);
          (rig.awarenessHalo.material as THREE.Material).dispose();
          if (rig.auraSprite) {
            (rig.auraSprite.material as THREE.Material).dispose();
          }
          const idx = interactables.indexOf(rig.hitProxy);
          if (idx !== -1) interactables.splice(idx, 1);
          rigMap.delete(id);
        }
      }

      // Update selection ring
      if (selectedBeing) {
        selectionRing.visible = true;
        selectionRing.position.set(
          selectedBeing.x,
          selectedBeing.species === 'pollinator'
            ? selectedBeing.y - 0.4
            : selectedBeing.y + 0.08,
          selectedBeing.z,
        );
        selectionRing.scale.setScalar(selectedBeing.sizeTrait);
      } else {
        selectionRing.visible = false;
      }
    },
    getSelectedPosition(id, out) {
      const rig = rigMap.get(id);
      if (!rig) return false;
      out.copy(rig.root.position);
      return true;
    },
    dispose() {
      staticDisposables.forEach((d) => d.dispose());
      dynamicTerrainDisposables.forEach((d) => d.dispose());
    },
  };
}
