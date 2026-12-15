import * as THREE from 'three';
import {
  ColorPalette,
  InspectableEntity,
  STAR_CONDUITS,
  TOWER_NODES,
} from '../simulation/cosmicConfig';

export interface TowerOfLifeHandle {
  group: THREE.Group;
  conduitsGroup: THREE.Group;
  interactables: THREE.Object3D[];
  update: (
    elapsedTime: number,
    palette: ColorPalette,
    speedMultiplier: number,
    showConduits: boolean,
  ) => void;
  dispose: () => void;
}

interface NodeAnimRef {
  coreMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshPhysicalMaterial;
  haloMat: THREE.SpriteMaterial;
  ringMesh: THREE.Mesh;
  gimbalMesh: THREE.Mesh;
  baseScale: number;
  phase: number;
}

interface ConduitPulseRef {
  curve: THREE.CatmullRomCurve3;
  pulseMesh: THREE.Mesh;
  tubeMat: THREE.MeshStandardMaterial;
  speed: number;
  offset: number;
}

const _scratchPos = new THREE.Vector3();
const _targetColor = new THREE.Color();
const _conduitTargetColor = new THREE.Color();

export function buildTowerOfLife(
  initialPalette: ColorPalette,
  roughnessMap: THREE.Texture,
  glowTexture: THREE.Texture,
  isSoftwareGl: boolean,
): TowerOfLifeHandle {
  const group = new THREE.Group();
  group.name = 'TowerOfLife';

  const conduitsGroup = new THREE.Group();
  conduitsGroup.name = 'StarConduits';
  group.add(conduitsGroup);

  const interactables: THREE.Object3D[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  // Shared metallic housing material (brushed dark cosmic titanium)
  const metalHousingMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#273248'),
    metalness: 0.9,
    roughness: 0.24,
    roughnessMap,
  });
  materialsToDispose.push(metalHousingMat);

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#d4af37'),
    metalness: 0.92,
    roughness: 0.18,
    emissive: new THREE.Color('#422006'),
    emissiveIntensity: 0.35,
  });
  materialsToDispose.push(goldTrimMat);

  // 1. Composite Multi-Part Cosmic Plinth Base (y = -16.5 to -13)
  const plinthGroup = new THREE.Group();
  const lathePoints = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(9.2, 0.0),
    new THREE.Vector2(8.6, 0.7),
    new THREE.Vector2(6.5, 1.3),
    new THREE.Vector2(5.4, 2.2),
    new THREE.Vector2(3.8, 3.0),
    new THREE.Vector2(0.0, 3.2),
  ];
  const plinthGeo = new THREE.LatheGeometry(lathePoints, 48);
  geometriesToDispose.push(plinthGeo);
  const plinthMesh = new THREE.Mesh(plinthGeo, metalHousingMat);
  plinthMesh.position.y = -16.5;
  plinthGroup.add(plinthMesh);

  const plinthTrimGeo = new THREE.TorusGeometry(6.8, 0.18, 12, 64);
  geometriesToDispose.push(plinthTrimGeo);
  const plinthTrimMesh = new THREE.Mesh(plinthTrimGeo, goldTrimMat);
  plinthTrimMesh.rotation.x = Math.PI / 2;
  plinthTrimMesh.position.y = -15.1;
  plinthGroup.add(plinthTrimMesh);

  const baseHaloMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.conduitColor),
    emissive: new THREE.Color(initialPalette.conduitColor),
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.2,
  });
  materialsToDispose.push(baseHaloMat);
  const baseHaloGeo = new THREE.TorusGeometry(9.8, 0.11, 12, 72);
  geometriesToDispose.push(baseHaloGeo);
  const baseHaloMesh = new THREE.Mesh(baseHaloGeo, baseHaloMat);
  baseHaloMesh.rotation.x = Math.PI / 2;
  baseHaloMesh.position.y = -16.2;
  plinthGroup.add(baseHaloMesh);
  group.add(plinthGroup);

  // 2. Central Helical Energy Spine & Crystalline Axis
  const spineCoreGeo = new THREE.CylinderGeometry(0.28, 0.45, 34.5, 16);
  geometriesToDispose.push(spineCoreGeo);
  const spineCoreMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#e0f2fe'),
    emissive: new THREE.Color(initialPalette.midColor),
    emissiveIntensity: 1.3,
    roughness: 0.12,
    metalness: 0.3,
    transparent: true,
    opacity: 0.85,
  });
  materialsToDispose.push(spineCoreMat);
  const spineCoreMesh = new THREE.Mesh(spineCoreGeo, spineCoreMat);
  spineCoreMesh.position.y = 3.6;
  group.add(spineCoreMesh);

  const helixMaterials: THREE.MeshStandardMaterial[] = [];
  for (let h = 0; h < 2; h++) {
    const helixPts: THREE.Vector3[] = [];
    const turns = 3.5;
    const steps = 84;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const angle = t * Math.PI * 2 * turns + h * Math.PI;
      const radius = 2.4 + Math.sin(t * Math.PI) * 1.4;
      const y = -13.5 + t * 34.5;
      helixPts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    const helixCurve = new THREE.CatmullRomCurve3(helixPts);
    const helixGeo = new THREE.TubeGeometry(helixCurve, 96, 0.1, 8, false);
    geometriesToDispose.push(helixGeo);
    const helixMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialPalette.conduitColor),
      emissive: new THREE.Color(initialPalette.conduitColor),
      emissiveIntensity: 1.6,
      roughness: 0.25,
      metalness: 0.2,
    });
    materialsToDispose.push(helixMat);
    helixMaterials.push(helixMat);
    const helixMesh = new THREE.Mesh(helixGeo, helixMat);
    group.add(helixMesh);
  }

  // 3. Build 10 Composite Sephiroth Nodes (4 parts each)
  const nodeMap = new Map(TOWER_NODES.map((n) => [n.id, n]));
  const nodeAnims: NodeAnimRef[] = [];

  const unitSphereGeo = new THREE.SphereGeometry(1, 24, 24);
  const crystalShellGeo = new THREE.IcosahedronGeometry(1.36, 1);
  const gimbalRingGeo = new THREE.TorusGeometry(1.52, 0.08, 12, 48);
  const outerHaloGeo = new THREE.TorusGeometry(1.88, 0.045, 10, 56);
  geometriesToDispose.push(unitSphereGeo, crystalShellGeo, gimbalRingGeo, outerHaloGeo);

  TOWER_NODES.forEach((nodeDef, idx) => {
    const nodeGroup = new THREE.Group();
    nodeGroup.position.set(...nodeDef.position);
    nodeGroup.scale.setScalar(nodeDef.radius);

    // Part A: Glowing inner celestial core (tinted to palette rather than clipping white)
    const coreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialPalette.towerNodeColor),
      emissive: new THREE.Color(initialPalette.towerNodeColor),
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.1,
    });
    materialsToDispose.push(coreMat);
    const coreMesh = new THREE.Mesh(unitSphereGeo, coreMat);
    nodeGroup.add(coreMesh);

    // Soft additive aura sprite around each Tower node
    const haloMat = new THREE.SpriteMaterial({
      map: glowTexture,
      color: new THREE.Color(initialPalette.towerNodeColor),
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    materialsToDispose.push(haloMat);
    const haloSprite = new THREE.Sprite(haloMat);
    haloSprite.scale.set(4.6, 4.6, 1);
    nodeGroup.add(haloSprite);

    // Part B: Faceted translucent crystal shell
    const crystalMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(initialPalette.conduitColor),
      roughness: 0.12,
      metalness: 0.15,
      transmission: isSoftwareGl ? 0 : 0.72,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.85,
      ior: 1.6,
      thickness: 0.9,
      clearcoat: 1.0,
      wireframe: false,
    });
    materialsToDispose.push(crystalMat);
    const crystalMesh = new THREE.Mesh(crystalShellGeo, crystalMat);
    nodeGroup.add(crystalMesh);

    // Part C: Brushed titanium gimbal ring
    const gimbalMesh = new THREE.Mesh(gimbalRingGeo, metalHousingMat);
    gimbalMesh.rotation.set(Math.PI / 4 + idx * 0.3, idx * 0.4, 0);
    nodeGroup.add(gimbalMesh);

    // Part D: Equatorial gold/energy halo ring
    const ringMesh = new THREE.Mesh(outerHaloGeo, goldTrimMat);
    ringMesh.rotation.x = Math.PI / 2;
    nodeGroup.add(ringMesh);

    // Attach inspection metadata for raycasting
    const entity: InspectableEntity = {
      id: `tower-node-${nodeDef.id}`,
      name: nodeDef.name,
      kind: 'Tower Node',
      subtitle: nodeDef.aspect,
      clusterId: 'tower-of-life',
      metrics: [
        { label: 'Tier', value: `Level ${nodeDef.tier} / 7` },
        { label: 'Links', value: `${nodeDef.edges.length} Lattice Edges` },
        {
          label: 'Coordinates',
          value: `(${nodeDef.position[0]}, ${nodeDef.position[1]}, ${nodeDef.position[2]})`,
        },
      ],
    };
    coreMesh.userData.inspectEntity = entity;
    crystalMesh.userData.inspectEntity = entity;
    interactables.push(coreMesh);

    group.add(nodeGroup);
    nodeAnims.push({
      coreMat,
      crystalMat,
      haloMat,
      ringMesh,
      gimbalMesh,
      baseScale: nodeDef.radius,
      phase: idx * 0.7,
    });
  });

  // 4. Sacred Lattice Edges between Tower Nodes
  const latticeMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(initialPalette.conduitColor),
    emissive: new THREE.Color(initialPalette.conduitColor),
    emissiveIntensity: 0.85,
    roughness: 0.3,
    metalness: 0.4,
    transparent: true,
    opacity: 0.78,
  });
  materialsToDispose.push(latticeMat);

  const builtEdgeKeys = new Set<string>();
  for (const node of TOWER_NODES) {
    for (const targetId of node.edges) {
      const pairKey = [node.id, targetId].sort().join('--');
      if (builtEdgeKeys.has(pairKey)) continue;
      builtEdgeKeys.add(pairKey);

      const targetNode = nodeMap.get(targetId);
      if (!targetNode) continue;

      const start = new THREE.Vector3(...node.position);
      const end = new THREE.Vector3(...targetNode.position);
      const mid = start.clone().add(end).multiplyScalar(0.5);
      // Slight radial bow away from axis for sculptural depth
      mid.x *= 1.12;
      mid.z *= 1.12;

      const edgeCurve = new THREE.CatmullRomCurve3([start, mid, end]);
      const edgeGeo = new THREE.TubeGeometry(edgeCurve, 24, 0.09, 6, false);
      geometriesToDispose.push(edgeGeo);
      const edgeMesh = new THREE.Mesh(edgeGeo, latticeMat);
      group.add(edgeMesh);
    }
  }

  // 5. Outward Star-System Conduits & Animated Energy Pulses
  const pulseGeo = new THREE.SphereGeometry(0.32, 12, 12);
  geometriesToDispose.push(pulseGeo);
  const pulseMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#ffffff'),
    emissive: new THREE.Color(initialPalette.towerNodeColor),
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });
  materialsToDispose.push(pulseMat);

  const conduitPulses: ConduitPulseRef[] = [];

  STAR_CONDUITS.forEach((conduit, idx) => {
    const sourceNode = nodeMap.get(conduit.fromNodeId);
    if (!sourceNode) return;

    const p0 = new THREE.Vector3(...sourceNode.position);
    const p3 = new THREE.Vector3(...conduit.targetPosition);
    const p1 = p0.clone().lerp(p3, 0.33);
    p1.y += 4.5 + (idx % 2) * 3.0;
    const p2 = p0.clone().lerp(p3, 0.68);
    p2.y -= 2.0;

    const curve = new THREE.CatmullRomCurve3([p0, p1, p2, p3]);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.12, 8, false);
    geometriesToDispose.push(tubeGeo);

    const tubeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(initialPalette.conduitColor),
      emissive: new THREE.Color(initialPalette.conduitColor),
      emissiveIntensity: 0.92,
      roughness: 0.25,
      metalness: 0.3,
      transparent: true,
      opacity: 0.72,
    });
    materialsToDispose.push(tubeMat);

    const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
    conduitsGroup.add(tubeMesh);

    const pulseMesh = new THREE.Mesh(pulseGeo, pulseMat);
    conduitsGroup.add(pulseMesh);

    conduitPulses.push({
      curve,
      pulseMesh,
      tubeMat,
      speed: 0.14 + (idx % 3) * 0.04,
      offset: idx * 0.27,
    });
  });

  // Towering Resonance Halo Rings around the Tower
  const crownHaloGeo = new THREE.TorusGeometry(9.2, 0.08, 12, 72);
  const midHaloGeo = new THREE.TorusGeometry(11.4, 0.06, 12, 84);
  geometriesToDispose.push(crownHaloGeo, midHaloGeo);

  const crownHaloMesh = new THREE.Mesh(crownHaloGeo, goldTrimMat);
  crownHaloMesh.position.y = 20.5;
  crownHaloMesh.rotation.x = Math.PI / 2 - 0.18;
  group.add(crownHaloMesh);

  const midHaloMesh = new THREE.Mesh(midHaloGeo, baseHaloMat);
  midHaloMesh.position.y = 3.0;
  midHaloMesh.rotation.x = Math.PI / 2 + 0.15;
  group.add(midHaloMesh);

  return {
    group,
    conduitsGroup,
    interactables,
    update(elapsedTime, palette, speedMultiplier, showConduits) {
      conduitsGroup.visible = showConduits;

      _targetColor.set(palette.towerNodeColor);
      _conduitTargetColor.set(palette.conduitColor);

      spineCoreMat.emissive.lerp(_conduitTargetColor, 0.08);
      baseHaloMat.color.lerp(_conduitTargetColor, 0.08);
      baseHaloMat.emissive.lerp(_conduitTargetColor, 0.08);
      latticeMat.color.lerp(_conduitTargetColor, 0.08);
      latticeMat.emissive.lerp(_conduitTargetColor, 0.08);
      pulseMat.emissive.lerp(_targetColor, 0.08);

      for (const hm of helixMaterials) {
        hm.color.lerp(_conduitTargetColor, 0.08);
        hm.emissive.lerp(_conduitTargetColor, 0.08);
      }

      const t = elapsedTime * Math.max(0.15, speedMultiplier);
      crownHaloMesh.rotation.z = t * 0.22;
      midHaloMesh.rotation.z = -t * 0.16;
      plinthTrimMesh.rotation.z = t * 0.1;

      for (let i = 0; i < nodeAnims.length; i++) {
        const na = nodeAnims[i];
        na.coreMat.color.lerp(_targetColor, 0.08);
        na.coreMat.emissive.lerp(_targetColor, 0.08);
        na.coreMat.emissiveIntensity =
          1.2 + Math.sin(t * 1.8 + na.phase) * 0.32;
        na.haloMat.color.lerp(_targetColor, 0.08);
        na.crystalMat.color.lerp(_conduitTargetColor, 0.08);
        na.gimbalMesh.rotation.y = t * 0.45 + na.phase;
        na.ringMesh.rotation.z = -t * 0.35 + na.phase;
      }

      if (showConduits) {
        for (let i = 0; i < conduitPulses.length; i++) {
          const cp = conduitPulses[i];
          cp.tubeMat.color.lerp(_conduitTargetColor, 0.08);
          cp.tubeMat.emissive.lerp(_conduitTargetColor, 0.08);
          const u = (elapsedTime * cp.speed * Math.max(0.2, speedMultiplier) + cp.offset) % 1;
          cp.curve.getPointAt(u, _scratchPos);
          cp.pulseMesh.position.copy(_scratchPos);
        }
      }
    },
    dispose() {
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}
