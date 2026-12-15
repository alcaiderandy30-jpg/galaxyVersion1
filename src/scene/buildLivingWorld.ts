import * as THREE from 'three';
import {
  BIOME_PRESETS,
  terrainHeightAt,
} from '../life/lifeEngine';
import {
  BiomePresetId,
  FloraPatch,
  LifeWorldState,
  LivingBeing,
  SpeciesId,
} from '../life/lifeTypes';

export interface LivingWorldSceneHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  rebuildTerrainAndFlora: (seed: number, biomeId: BiomePresetId, flora: FloraPatch[]) => void;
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
  legs: THREE.Mesh[];
  wings: THREE.Mesh[];
  hitProxy: THREE.Mesh;
  phase: number;
}

const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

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
    const x = (s % 256);
    s = (s * 16807) % 2147483647;
    const y = (s % 256);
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
  const beingsGroup = new THREE.Group();
  group.add(terrainGroup, beingsGroup);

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

  // Shared geometries for composite creature parts
  const herbBodyGeo = new THREE.CapsuleGeometry(0.32, 0.72, 6, 12);
  herbBodyGeo.rotateX(Math.PI / 2);
  const herbHeadGeo = new THREE.SphereGeometry(0.22, 12, 12);
  const herbLegGeo = new THREE.CylinderGeometry(0.055, 0.04, 0.56, 8);
  const herbHornGeo = new THREE.ConeGeometry(0.06, 0.38, 6);

  const predBodyGeo = new THREE.CapsuleGeometry(0.3, 0.92, 6, 12);
  predBodyGeo.rotateX(Math.PI / 2);
  const predSnoutGeo = new THREE.ConeGeometry(0.18, 0.44, 6);
  predSnoutGeo.rotateX(Math.PI / 2);
  const predLegGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.58, 8);
  const predCrestGeo = new THREE.ConeGeometry(0.08, 0.28, 5);

  const pollBodyGeo = new THREE.OctahedronGeometry(0.22, 0);
  const pollWingGeo = new THREE.PlaneGeometry(0.55, 0.34);
  const shadowDiscGeo = new THREE.CircleGeometry(0.7, 16);
  shadowDiscGeo.rotateX(-Math.PI / 2);
  const hitBoxGeo = new THREE.BoxGeometry(1.5, 1.5, 1.5);

  staticDisposables.push(
    herbBodyGeo,
    herbHeadGeo,
    herbLegGeo,
    herbHornGeo,
    predBodyGeo,
    predSnoutGeo,
    predLegGeo,
    predCrestGeo,
    pollBodyGeo,
    pollWingGeo,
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

  // Rainfall streaks particle overlay
  const rainCount = 900;
  const rainGeo = new THREE.BufferGeometry();
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 90;
    rainPos[i * 3 + 1] = Math.random() * 28;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 90;
  }
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.PointsMaterial({
    color: new THREE.Color('#7dd3fc'),
    size: 0.22,
    transparent: true,
    opacity: 0.55,
  });
  const rainPoints = new THREE.Points(rainGeo, rainMat);
  rainPoints.visible = false;
  group.add(rainPoints);
  staticDisposables.push(rainGeo, rainMat);

  // Dynamic terrain/flora references
  let treeInstanced: THREE.InstancedMesh | null = null;
  let canopyInstanced: THREE.InstancedMesh | null = null;
  let shrubInstanced: THREE.InstancedMesh | null = null;
  let treePatches: FloraPatch[] = [];
  let shrubPatches: FloraPatch[] = [];
  let waterMesh: THREE.Mesh | null = null;

  function rebuildTerrainAndFlora(
    seed: number,
    biomeId: BiomePresetId,
    flora: FloraPatch[],
  ) {
    // Clean old terrain/flora
    while (terrainGroup.children.length > 0) {
      terrainGroup.remove(terrainGroup.children[0]);
    }
    while (dynamicTerrainDisposables.length > 0) {
      dynamicTerrainDisposables.pop()?.dispose();
    }

    const biome = BIOME_PRESETS[biomeId];

    // 1. Displaced Island Terrain with elevation-blended vertex colors
    const size = 104;
    const segs = 88;
    const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
    terrainGeo.rotateX(-Math.PI / 2);

    const posAttr = terrainGeo.attributes.position;
    const colors = new Float32Array(posAttr.count * 3);
    const cLow = new THREE.Color(biome.groundLowHex);
    const cMid = new THREE.Color(biome.groundMidHex);
    const cHigh = new THREE.Color(biome.groundHighHex);

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const h = terrainHeightAt(vx, vz, seed, biomeId);
      posAttr.setY(i, h);

      const rel = h - biome.waterLevel;
      if (rel < 0.12) {
        _tmpColor.copy(cLow);
      } else if (rel < 0.75) {
        const t = Math.min(1, (rel - 0.12) / 0.63);
        _tmpColor.copy(cLow).lerp(cMid, t);
      } else if (rel < 1.6) {
        _tmpColor.copy(cMid);
      } else {
        const t = Math.min(1, (rel - 1.6) / 1.6);
        _tmpColor.copy(cMid).lerp(cHigh, t);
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
      bumpScale: 0.14,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    terrainGroup.add(terrainMesh);
    dynamicTerrainDisposables.push(terrainGeo, terrainMat);

    // 2. Vast Ocean Horizon & Central Basin Water Surface
    const waterGeo = new THREE.CircleGeometry(240, 64);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(biome.waterHex),
      roughness: 0.14,
      metalness: 0.1,
      clearcoat: 0.9,
      transparent: true,
      opacity: 0.85,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.position.y = biome.waterLevel;
    terrainGroup.add(waterMesh);
    dynamicTerrainDisposables.push(waterGeo, waterMat);

    // 3. Instanced Trees & Food Shrubs
    treePatches = flora.filter((f) => f.kind === 'tree');
    shrubPatches = flora.filter((f) => f.kind === 'shrub');

    if (treePatches.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 2.0, 7);
      trunkGeo.translate(0, 1.0, 0);
      const canopyGeo = new THREE.IcosahedronGeometry(1.15, 1);
      canopyGeo.translate(0, 2.55, 0);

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
        trunkGeo,
        trunkMat,
        treePatches.length,
      );
      canopyInstanced = new THREE.InstancedMesh(
        canopyGeo,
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

        _tmpColor.copy(baseFolColor).offsetHSL(((idx % 5) - 2) * 0.015, 0, ((idx % 3) - 1) * 0.04);
        canopyInstanced!.setColorAt(idx, _tmpColor);
      });
      treeInstanced.instanceMatrix.needsUpdate = true;
      canopyInstanced.instanceMatrix.needsUpdate = true;
      if (canopyInstanced.instanceColor) canopyInstanced.instanceColor.needsUpdate = true;
      treeInstanced.computeBoundingSphere();
      canopyInstanced.computeBoundingSphere();

      terrainGroup.add(treeInstanced, canopyInstanced);
      dynamicTerrainDisposables.push(trunkGeo, canopyGeo, trunkMat, canopyMat);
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
    const legs: THREE.Mesh[] = [];
    const wings: THREE.Mesh[] = [];

    const hitProxy = new THREE.Mesh(hitBoxGeo, hitMat);
    hitProxy.position.y = 0.65;
    hitProxy.userData.beingId = b.id;
    root.add(hitProxy);
    interactables.push(hitProxy);

    if (b.species === 'herbivore') {
      const body = new THREE.Mesh(herbBodyGeo, herbCoatMat);
      body.position.y = 0.62;
      body.castShadow = true;
      root.add(body);

      const head = new THREE.Mesh(herbHeadGeo, herbCoatMat);
      head.position.set(0, 0.96, 0.48);
      root.add(head);

      const hornL = new THREE.Mesh(herbHornGeo, herbHornMat);
      hornL.position.set(-0.1, 1.24, 0.46);
      hornL.rotation.z = 0.25;
      const hornR = new THREE.Mesh(herbHornGeo, herbHornMat);
      hornR.position.set(0.1, 1.24, 0.46);
      hornR.rotation.z = -0.25;
      root.add(hornL, hornR);

      const legOffsets: Array<[number, number]> = [
        [-0.18, 0.28],
        [0.18, 0.28],
        [-0.18, -0.28],
        [0.18, -0.28],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(herbLegGeo, herbCoatMat);
        leg.position.set(lx, 0.28, lz);
        root.add(leg);
        legs.push(leg);
      }

      const shadow = new THREE.Mesh(shadowDiscGeo, shadowMat);
      shadow.position.y = 0.02;
      root.add(shadow);
    } else if (b.species === 'predator') {
      const body = new THREE.Mesh(predBodyGeo, predCoatMat);
      body.position.y = 0.62;
      body.castShadow = true;
      root.add(body);

      const snout = new THREE.Mesh(predSnoutGeo, predCoatMat);
      snout.position.set(0, 0.78, 0.62);
      root.add(snout);

      const crest = new THREE.Mesh(predCrestGeo, predEyeMat);
      crest.position.set(0, 0.98, 0.46);
      root.add(crest);

      const legOffsets: Array<[number, number]> = [
        [-0.2, 0.34],
        [0.2, 0.34],
        [-0.2, -0.34],
        [0.2, -0.34],
      ];
      for (const [lx, lz] of legOffsets) {
        const leg = new THREE.Mesh(predLegGeo, predCoatMat);
        leg.position.set(lx, 0.28, lz);
        root.add(leg);
        legs.push(leg);
      }

      const shadow = new THREE.Mesh(shadowDiscGeo, shadowMat);
      shadow.position.y = 0.02;
      root.add(shadow);
    } else {
      const body = new THREE.Mesh(pollBodyGeo, pollCoreMat);
      root.add(body);

      const wingL = new THREE.Mesh(pollWingGeo, pollWingMat);
      wingL.position.set(-0.32, 0.05, 0);
      const wingR = new THREE.Mesh(pollWingGeo, pollWingMat);
      wingR.position.set(0.32, 0.05, 0);
      root.add(wingL, wingR);
      wings.push(wingL, wingR);

      const auraMat = new THREE.SpriteMaterial({
        map: glowTexture,
        color: new THREE.Color('#38bdf8'),
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const aura = new THREE.Sprite(auraMat);
      aura.scale.set(1.8, 1.8, 1);
      root.add(aura);
    }

    beingsGroup.add(root);
    return {
      id: b.id,
      species: b.species,
      root,
      legs,
      wings,
      hitProxy,
      phase: idx * 0.85,
    };
  }

  rebuildTerrainAndFlora(
    initialWorld.controls.seed,
    initialWorld.controls.biome,
    initialWorld.flora,
  );

  return {
    group,
    interactables,
    rebuildTerrainAndFlora,
    syncWorld(world, selectedId, realTime) {
      // 1. Update food shrub scales dynamically as they are grazed & regrown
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

      // 2. Rainfall particles
      const showRain = world.controls.rainfall > 1.25;
      rainPoints.visible = showRain;
      if (showRain) {
        const pos = rainGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < rainCount; i++) {
          let ry = pos.getY(i) - 0.42;
          if (ry < 0) ry = 28;
          pos.setY(i, ry);
        }
        pos.needsUpdate = true;
      }

      // 3. Sync living beings with 3D rigs
      const activeIds = new Set<string>();
      let selectedBeing: LivingBeing | null = null;

      for (let i = 0; i < world.beings.length; i++) {
        const b = world.beings[i];
        activeIds.add(b.id);
        if (b.id === selectedId) selectedBeing = b;

        let rig = rigMap.get(b.id);
        if (!rig) {
          rig = createBeingRig(b, i);
          rigMap.set(b.id, rig);
        }

        rig.root.position.set(b.x, b.y, b.z);
        rig.root.rotation.y = Math.PI / 2 - b.heading;
        rig.root.scale.setScalar(b.sizeTrait);

        const stride = Math.sin(realTime * 9.0 + rig.phase) * 0.42;
        if (rig.legs.length === 4) {
          rig.legs[0].rotation.x = stride;
          rig.legs[1].rotation.x = -stride;
          rig.legs[2].rotation.x = -stride;
          rig.legs[3].rotation.x = stride;
        }
        if (rig.wings.length === 2) {
          const flap = Math.sin(realTime * 16.0 + rig.phase) * 0.65;
          rig.wings[0].rotation.z = flap;
          rig.wings[1].rotation.z = -flap;
        }
      }

      // Remove dead beings
      for (const [id, rig] of rigMap.entries()) {
        if (!activeIds.has(id)) {
          beingsGroup.remove(rig.root);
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
