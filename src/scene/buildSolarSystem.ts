import * as THREE from 'three';
import {
  InspectableEntity,
  SOLAR_PLANETS,
  SOLAR_SYSTEM_CENTER,
  computeOrbitalPosition,
} from '../simulation/cosmicConfig';
import {
  createPlanetTexture,
  createSaturnRingTexture,
} from './proceduralTextures';

export interface SolarSystemHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  update: (
    orbitTime: number,
    realTime: number,
    showOrbits: boolean,
  ) => void;
  dispose: () => void;
}

interface PlanetInstance {
  pivot: THREE.Group;
  mesh: THREE.Mesh;
  moonPivot?: THREE.Group;
  def: (typeof SOLAR_PLANETS)[number];
}

const _dummyObj = new THREE.Object3D();
const _tempColor = new THREE.Color();

export function buildSolarSystem(
  glowTexture: THREE.Texture,
  maxAnisotropy: number,
): SolarSystemHandle {
  const group = new THREE.Group();
  group.name = 'SolarSystem';
  group.position.set(...SOLAR_SYSTEM_CENTER);

  const orbitsGroup = new THREE.Group();
  orbitsGroup.name = 'PlanetaryOrbits';
  group.add(orbitsGroup);

  const interactables: THREE.Object3D[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];
  const texturesToDispose: THREE.Texture[] = [];

  // 1. Composite Sun (4 parts: Photosphere, Corona Shell, Flare Ring 1, Flare Ring 2)
  const sunGroup = new THREE.Group();
  const sunGeo = new THREE.SphereGeometry(2.45, 36, 36);
  geometriesToDispose.push(sunGeo);
  const sunMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fffbeb'),
    emissive: new THREE.Color('#ff9d00'),
    emissiveIntensity: 2.6,
    roughness: 0.25,
    metalness: 0.0,
  });
  materialsToDispose.push(sunMat);
  const sunCore = new THREE.Mesh(sunGeo, sunMat);
  sunGroup.add(sunCore);

  const coronaGeo = new THREE.SphereGeometry(2.92, 32, 32);
  geometriesToDispose.push(coronaGeo);
  const coronaMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#ffb703'),
    transparent: true,
    opacity: 0.28,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materialsToDispose.push(coronaMat);
  const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
  sunGroup.add(coronaMesh);

  const sunSpriteMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#ffaa33'),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materialsToDispose.push(sunSpriteMat);
  const sunGlowSprite = new THREE.Sprite(sunSpriteMat);
  sunGlowSprite.scale.set(13, 13, 1);
  sunGroup.add(sunGlowSprite);

  const flareRingGeo = new THREE.TorusGeometry(3.25, 0.045, 8, 64);
  geometriesToDispose.push(flareRingGeo);
  const flareRingMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fde047'),
    transparent: true,
    opacity: 0.45,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materialsToDispose.push(flareRingMat);
  const flareRing = new THREE.Mesh(flareRingGeo, flareRingMat);
  flareRing.rotation.x = Math.PI / 2 - 0.35;
  sunGroup.add(flareRing);

  const sunLight = new THREE.PointLight('#ffd180', 42, 65, 1.4);
  sunGroup.add(sunLight);

  const sunEntity: InspectableEntity = {
    id: 'solar-sun',
    name: 'Helios (Sun)',
    kind: 'Solar Core',
    subtitle: 'G2V Main-Sequence Star',
    clusterId: 'solar-system',
    metrics: [
      { label: 'Photosphere', value: '5,778 K' },
      { label: 'System Mass', value: '99.86% Total' },
      { label: 'Bound Worlds', value: '8 Planets' },
    ],
  };
  sunCore.userData.inspectEntity = sunEntity;
  interactables.push(sunCore);
  group.add(sunGroup);

  // 2. Shared Planet & Ring Geometries
  const unitSphereGeo = new THREE.SphereGeometry(1, 28, 28);
  const atmosphereGeo = new THREE.SphereGeometry(1.08, 24, 24);
  const saturnRingGeo = new THREE.RingGeometry(1.38, 2.55, 64);
  const saturnRingTex = createSaturnRingTexture(maxAnisotropy);
  geometriesToDispose.push(unitSphereGeo, atmosphereGeo, saturnRingGeo);
  texturesToDispose.push(saturnRingTex);

  const planetInstances: PlanetInstance[] = [];

  SOLAR_PLANETS.forEach((def, idx) => {
    const isGasGiant = def.id === 'jupiter' || def.id === 'saturn' || def.id === 'uranus' || def.id === 'neptune';
    const tex = createPlanetTexture(
      def.colorPrimary,
      def.colorSecondary,
      isGasGiant,
      101 + idx * 37,
      maxAnisotropy,
    );
    texturesToDispose.push(tex);

    const planetMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#ffffff'),
      map: tex,
      roughness: isGasGiant ? 0.55 : 0.78,
      metalness: 0.06,
      emissive: new THREE.Color(def.colorPrimary),
      emissiveIntensity: 0.14,
    });
    materialsToDispose.push(planetMat);

    const pivot = new THREE.Group();
    const planetMesh = new THREE.Mesh(unitSphereGeo, planetMat);
    planetMesh.scale.setScalar(def.radius);
    pivot.add(planetMesh);

    // Subtle atmospheric rim on Earth, Venus, and Gas Giants
    if (def.id === 'earth' || def.id === 'venus' || isGasGiant) {
      const atmoMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(def.colorPrimary),
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        side: THREE.BackSide,
        depthWrite: false,
      });
      materialsToDispose.push(atmoMat);
      const atmoMesh = new THREE.Mesh(atmosphereGeo, atmoMat);
      atmoMesh.scale.setScalar(def.radius);
      pivot.add(atmoMesh);
    }

    // Saturn rings
    if (def.hasRings) {
      const ringMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#ffffff'),
        map: saturnRingTex,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.65,
        metalness: 0.05,
        depthWrite: false,
      });
      materialsToDispose.push(ringMat);
      const ringMesh = new THREE.Mesh(saturnRingGeo, ringMat);
      ringMesh.scale.setScalar(def.radius);
      ringMesh.rotation.x = Math.PI / 2 - 0.42;
      pivot.add(ringMesh);
    }

    // Earth's Moon
    let moonPivot: THREE.Group | undefined;
    if (def.hasMoon) {
      moonPivot = new THREE.Group();
      const moonMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#cbd5e1'),
        roughness: 0.9,
        metalness: 0.02,
      });
      materialsToDispose.push(moonMat);
      const moonMesh = new THREE.Mesh(unitSphereGeo, moonMat);
      moonMesh.scale.setScalar(0.11);
      moonMesh.position.set(0.92, 0.06, 0);
      moonPivot.add(moonMesh);
      pivot.add(moonPivot);
    }

    // Inspection metadata
    const entity: InspectableEntity = {
      id: `planet-${def.id}`,
      name: def.name,
      kind: 'Planet',
      subtitle: def.classification,
      clusterId: 'solar-system',
      metrics: [
        { label: 'Orbit Distance', value: `${def.distanceAu.toFixed(2)} AU` },
        { label: 'Orbital Period', value: `${def.orbitalPeriodDays.toLocaleString()} d` },
        { label: 'Inclination', value: `${((def.inclination * 180) / Math.PI).toFixed(1)}°` },
      ],
    };
    planetMesh.userData.inspectEntity = entity;
    interactables.push(planetMesh);
    group.add(pivot);

    // Orbital Path Ring (LineLoop)
    const orbitPts: THREE.Vector3[] = [];
    const segments = 96;
    for (let s = 0; s < segments; s++) {
      const theta = (s / segments) * Math.PI * 2;
      const [ox, oy, oz] = computeOrbitalPosition(
        def.orbitRadius,
        1,
        theta,
        0,
        def.inclination,
      );
      orbitPts.push(new THREE.Vector3(ox, oy, oz));
    }
    const orbitGeo = new THREE.BufferGeometry().setFromPoints(orbitPts);
    geometriesToDispose.push(orbitGeo);
    const orbitMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(def.colorPrimary),
      transparent: true,
      opacity: 0.36,
    });
    materialsToDispose.push(orbitMat);
    const orbitLoop = new THREE.LineLoop(orbitGeo, orbitMat);
    orbitsGroup.add(orbitLoop);

    planetInstances.push({ pivot, mesh: planetMesh, moonPivot, def });
  });

  // 3. Asteroid Belt (InstancedMesh of 220 asteroids between Mars & Jupiter)
  const asteroidCount = 220;
  const asteroidGeo = new THREE.DodecahedronGeometry(0.08, 0);
  geometriesToDispose.push(asteroidGeo);
  const asteroidMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#94a3b8'),
    roughness: 0.88,
    metalness: 0.15,
  });
  materialsToDispose.push(asteroidMat);

  const asteroidMesh = new THREE.InstancedMesh(
    asteroidGeo,
    asteroidMat,
    asteroidCount,
  );
  for (let i = 0; i < asteroidCount; i++) {
    const angle = (i / asteroidCount) * Math.PI * 2 + (i % 7) * 0.13;
    const radius = 11.4 + ((i * 17) % 100) / 100 * 1.3;
    const y = (((i * 31) % 100) / 100 - 0.5) * 0.65;
    _dummyObj.position.set(
      Math.cos(angle) * radius,
      y,
      Math.sin(angle) * radius,
    );
    _dummyObj.rotation.set(i * 0.4, i * 0.7, i * 0.2);
    const s = 0.65 + ((i * 23) % 100) / 100 * 0.85;
    _dummyObj.scale.set(s, s * 0.75, s * 1.1);
    _dummyObj.updateMatrix();
    asteroidMesh.setMatrixAt(i, _dummyObj.matrix);

    const shade = 0.65 + ((i * 13) % 35) / 100;
    _tempColor.setRGB(shade * 0.9, shade * 0.85, shade * 0.78);
    asteroidMesh.setColorAt(i, _tempColor);
  }
  asteroidMesh.instanceMatrix.needsUpdate = true;
  if (asteroidMesh.instanceColor) asteroidMesh.instanceColor.needsUpdate = true;
  asteroidMesh.computeBoundingSphere();
  group.add(asteroidMesh);

  return {
    group,
    interactables,
    update(orbitTime, realTime, showOrbits) {
      orbitsGroup.visible = showOrbits;

      sunCore.rotation.y = realTime * 0.18;
      flareRing.rotation.z = realTime * 0.35;
      coronaMesh.scale.setScalar(1 + Math.sin(realTime * 2.2) * 0.025);

      asteroidMesh.rotation.y = orbitTime * 0.08;

      for (let i = 0; i < planetInstances.length; i++) {
        const p = planetInstances[i];
        const [x, y, z] = computeOrbitalPosition(
          p.def.orbitRadius,
          p.def.orbitSpeed,
          orbitTime,
          p.def.initialPhase,
          p.def.inclination,
        );
        p.pivot.position.set(x, y, z);
        p.mesh.rotation.y = orbitTime * p.def.rotationSpeed;
        if (p.moonPivot) {
          p.moonPivot.rotation.y = orbitTime * 3.8;
        }
      }
    },
    dispose() {
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
      texturesToDispose.forEach((t) => t.dispose());
    },
  };
}
