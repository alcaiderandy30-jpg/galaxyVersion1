import * as THREE from 'three';
import {
  AETHER_CROWN_CENTER,
  ColorPalette,
  InspectableEntity,
  NEBULA_NEXUS_CENTER,
} from '../simulation/cosmicConfig';

export interface GalaxyAndClustersHandle {
  group: THREE.Group;
  interactables: THREE.Object3D[];
  update: (
    particleTime: number,
    realTime: number,
    palette: ColorPalette,
    particleScale: number,
    showParticles: boolean,
    pixelRatio: number,
  ) => void;
  dispose: () => void;
}

const _cCore = new THREE.Color();
const _cMid = new THREE.Color();
const _cOuter = new THREE.Color();
const _cCrown = new THREE.Color();

export function buildClustersAndGalaxy(
  initialPalette: ColorPalette,
  glowTexture: THREE.Texture,
  roughnessMap: THREE.Texture,
): GalaxyAndClustersHandle {
  const group = new THREE.Group();
  group.name = 'GalaxyAndClusters';

  const interactables: THREE.Object3D[] = [];
  const geometriesToDispose: THREE.BufferGeometry[] = [];
  const materialsToDispose: THREE.Material[] = [];

  // =========================================================================
  // 1. Swirling Spiral Galaxy Cosmic Energy Particle System (14,000 particles)
  // =========================================================================
  const galaxyCount = 14000;
  const galaxyGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(galaxyCount * 3);
  const aRadius = new Float32Array(galaxyCount);
  const aAngle = new Float32Array(galaxyCount);
  const aRandom = new Float32Array(galaxyCount * 3);
  const aSize = new Float32Array(galaxyCount);

  const branches = 4;
  const maxGalaxyRadius = 86;

  for (let i = 0; i < galaxyCount; i++) {
    const rNorm = Math.pow(Math.random(), 1.35);
    const radius = 3.0 + rNorm * maxGalaxyRadius;
    const branchAngle = ((i % branches) / branches) * Math.PI * 2;
    const spinAngle = radius * 0.115;

    const scatterScale = (1 - rNorm * 0.35) * (1.2 + radius * 0.085);
    const rx = (Math.random() - 0.5) * 2 * scatterScale;
    const ry = (Math.random() - 0.5) * 2 * (1.1 + rNorm * 4.5);
    const rz = (Math.random() - 0.5) * 2 * scatterScale;

    positions[i * 3] = Math.cos(branchAngle + spinAngle) * radius + rx;
    positions[i * 3 + 1] = ry - 2.0;
    positions[i * 3 + 2] = Math.sin(branchAngle + spinAngle) * radius + rz;

    aRadius[i] = rNorm;
    aAngle[i] = branchAngle + spinAngle;
    aRandom[i * 3] = rx;
    aRandom[i * 3 + 1] = ry;
    aRandom[i * 3 + 2] = rz;
    aSize[i] = 0.6 + Math.random() * 1.9;
  }

  galaxyGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  galaxyGeo.setAttribute('aRadius', new THREE.BufferAttribute(aRadius, 1));
  galaxyGeo.setAttribute('aAngle', new THREE.BufferAttribute(aAngle, 1));
  galaxyGeo.setAttribute('aRandom', new THREE.BufferAttribute(aRandom, 3));
  galaxyGeo.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
  geometriesToDispose.push(galaxyGeo);

  const galaxyUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uParticleScale: { value: 1.0 },
    uCoreColor: { value: new THREE.Color(initialPalette.coreColor) },
    uMidColor: { value: new THREE.Color(initialPalette.midColor) },
    uOuterColor: { value: new THREE.Color(initialPalette.outerColor) },
  };

  const galaxyShaderMat = new THREE.ShaderMaterial({
    uniforms: galaxyUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uParticleScale;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uOuterColor;

      attribute float aRadius;
      attribute float aAngle;
      attribute vec3 aRandom;
      attribute float aSize;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        // Differential galactic rotation: inner particles swirl faster
        float angularRate = mix(0.45, 0.06, pow(aRadius, 0.7));
        float rot = uTime * angularRate;
        float cosR = cos(rot);
        float sinR = sin(rot);

        vec3 rotated;
        rotated.x = position.x * cosR - position.z * sinR;
        rotated.z = position.x * sinR + position.z * cosR;
        rotated.y = position.y + sin(uTime * 0.9 + aRadius * 8.0 + aAngle) * (0.45 + aRadius * 1.2);

        vec4 mvPosition = modelViewMatrix * vec4(rotated, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = aSize * uParticleScale * uPixelRatio * (185.0 / dist);
        gl_PointSize = clamp(gl_PointSize, 1.2, 42.0);

        // Smooth 3-stop radial color gradient
        vec3 col = mix(uCoreColor, uMidColor, smoothstep(0.0, 0.45, aRadius));
        col = mix(col, uOuterColor, smoothstep(0.4, 1.0, aRadius));
        vColor = col;
        vAlpha = mix(0.95, 0.45, aRadius);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        if (d > 0.5) discard;
        float core = exp(-d * d * 18.0);
        float halo = pow(max(0.0, 1.0 - d * 2.0), 2.2) * 0.65;
        float strength = core + halo;
        gl_FragColor = vec4(vColor * (1.0 + core * 0.6), strength * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  materialsToDispose.push(galaxyShaderMat);

  const galaxyPoints = new THREE.Points(galaxyGeo, galaxyShaderMat);
  galaxyPoints.frustumCulled = false;
  group.add(galaxyPoints);

  // =========================================================================
  // 2. Vertical Helical Cosmic Energy Stream around the Tower of Life (3,200)
  // =========================================================================
  const vortexCount = 3200;
  const vortexGeo = new THREE.BufferGeometry();
  const vPos = new Float32Array(vortexCount * 3);
  const vPhase = new Float32Array(vortexCount);
  const vHeight = new Float32Array(vortexCount);
  const vSize = new Float32Array(vortexCount);

  for (let i = 0; i < vortexCount; i++) {
    const t = Math.random();
    const y = -16 + t * 40;
    const radius = 3.2 + Math.sin(t * Math.PI) * 7.8 + (Math.random() - 0.5) * 3.0;
    const angle = Math.random() * Math.PI * 2;
    vPos[i * 3] = Math.cos(angle) * radius;
    vPos[i * 3 + 1] = y;
    vPos[i * 3 + 2] = Math.sin(angle) * radius;
    vPhase[i] = angle;
    vHeight[i] = t;
    vSize[i] = 0.7 + Math.random() * 1.4;
  }

  vortexGeo.setAttribute('position', new THREE.BufferAttribute(vPos, 3));
  vortexGeo.setAttribute('aPhase', new THREE.BufferAttribute(vPhase, 1));
  vortexGeo.setAttribute('aHeight', new THREE.BufferAttribute(vHeight, 1));
  vortexGeo.setAttribute('aSize', new THREE.BufferAttribute(vSize, 1));
  geometriesToDispose.push(vortexGeo);

  const vortexUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uParticleScale: { value: 1.0 },
    uColorA: { value: new THREE.Color(initialPalette.conduitColor) },
    uColorB: { value: new THREE.Color(initialPalette.towerNodeColor) },
  };

  const vortexMat = new THREE.ShaderMaterial({
    uniforms: vortexUniforms,
    vertexShader: `
      uniform float uTime;
      uniform float uPixelRatio;
      uniform float uParticleScale;
      uniform vec3 uColorA;
      uniform vec3 uColorB;

      attribute float aPhase;
      attribute float aHeight;
      attribute float aSize;

      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float h = fract(aHeight + uTime * 0.055);
        float y = -16.0 + h * 40.0;
        float radius = length(position.xz) * (0.75 + 0.35 * sin(h * 3.14159));
        float angle = aPhase + uTime * 0.65 + h * 4.2;

        vec3 displaced = vec3(cos(angle) * radius, y, sin(angle) * radius);
        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        gl_Position = projectionMatrix * mvPosition;

        float dist = max(1.0, -mvPosition.z);
        gl_PointSize = aSize * uParticleScale * uPixelRatio * (155.0 / dist);
        gl_PointSize = clamp(gl_PointSize, 1.2, 34.0);

        vColor = mix(uColorA, uColorB, sin(h * 3.14159));
        vAlpha = smoothstep(0.0, 0.15, h) * smoothstep(1.0, 0.82, h) * 0.85;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        float d = distance(gl_PointCoord, vec2(0.5));
        if (d > 0.5) discard;
        float glow = exp(-d * d * 16.0);
        gl_FragColor = vec4(vColor * 1.25, glow * vAlpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  materialsToDispose.push(vortexMat);

  const vortexPoints = new THREE.Points(vortexGeo, vortexMat);
  vortexPoints.frustumCulled = false;
  group.add(vortexPoints);

  // =========================================================================
  // 3. Distant Background Starfield Dome (3,200 crisp stars)
  // =========================================================================
  const bgStarCount = 3200;
  const bgStarGeo = new THREE.BufferGeometry();
  const bgPos = new Float32Array(bgStarCount * 3);
  const bgCol = new Float32Array(bgStarCount * 3);
  const starTints = [
    new THREE.Color('#e2e8f0'),
    new THREE.Color('#bae6fd'),
    new THREE.Color('#fef3c7'),
    new THREE.Color('#ddd6fe'),
  ];

  for (let i = 0; i < bgStarCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 175 + Math.random() * 180;
    bgPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    bgPos[i * 3 + 1] = r * Math.cos(phi);
    bgPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = starTints[i % starTints.length];
    const b = 0.55 + Math.random() * 0.45;
    bgCol[i * 3] = c.r * b;
    bgCol[i * 3 + 1] = c.g * b;
    bgCol[i * 3 + 2] = c.b * b;
  }

  bgStarGeo.setAttribute('position', new THREE.BufferAttribute(bgPos, 3));
  bgStarGeo.setAttribute('color', new THREE.BufferAttribute(bgCol, 3));
  geometriesToDispose.push(bgStarGeo);

  const bgStarMat = new THREE.PointsMaterial({
    size: 0.9,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.85,
  });
  materialsToDispose.push(bgStarMat);
  const bgStars = new THREE.Points(bgStarGeo, bgStarMat);
  group.add(bgStars);

  // =========================================================================
  // 4. Nebula Nexus Cluster (Binary Pulsar + Accretion Rings + Relic Moons)
  // =========================================================================
  const nebulaGroup = new THREE.Group();
  nebulaGroup.position.set(...NEBULA_NEXUS_CENTER);

  const binaryPivot = new THREE.Group();
  const pulsarGeo = new THREE.SphereGeometry(1.35, 24, 24);
  const pulsarBGeo = new THREE.SphereGeometry(0.95, 24, 24);
  const accretionGeo = new THREE.TorusGeometry(6.8, 0.24, 14, 72);
  const outerRingGeo = new THREE.TorusGeometry(10.5, 0.1, 10, 84);
  geometriesToDispose.push(pulsarGeo, pulsarBGeo, accretionGeo, outerRingGeo);

  const pulsarAMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f5d0fe'),
    emissive: new THREE.Color('#d946ef'),
    emissiveIntensity: 2.5,
    roughness: 0.15,
  });
  const pulsarBMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cffafe'),
    emissive: new THREE.Color('#22d3ee'),
    emissiveIntensity: 2.3,
    roughness: 0.15,
  });
  const accretionMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#a855f7'),
    emissive: new THREE.Color('#9333ea'),
    emissiveIntensity: 1.4,
    roughness: 0.35,
    metalness: 0.4,
  });
  const metalCollarMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#334155'),
    metalness: 0.88,
    roughness: 0.22,
    roughnessMap,
  });
  materialsToDispose.push(pulsarAMat, pulsarBMat, accretionMat, metalCollarMat);

  const pulsarA = new THREE.Mesh(pulsarGeo, pulsarAMat);
  pulsarA.position.set(2.4, 0, 0);
  const pulsarB = new THREE.Mesh(pulsarBGeo, pulsarBMat);
  pulsarB.position.set(-2.4, 0, 0);
  binaryPivot.add(pulsarA, pulsarB);
  nebulaGroup.add(binaryPivot);

  const accretionMesh = new THREE.Mesh(accretionGeo, accretionMat);
  accretionMesh.rotation.x = Math.PI / 2 - 0.28;
  nebulaGroup.add(accretionMesh);

  const nebulaOuterRing = new THREE.Mesh(outerRingGeo, metalCollarMat);
  nebulaOuterRing.rotation.x = Math.PI / 2 + 0.22;
  nebulaGroup.add(nebulaOuterRing);

  const nebulaSpriteMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#c084fc'),
    transparent: true,
    opacity: 0.48,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materialsToDispose.push(nebulaSpriteMat);
  const nebulaSprite = new THREE.Sprite(nebulaSpriteMat);
  nebulaSprite.scale.set(24, 24, 1);
  nebulaGroup.add(nebulaSprite);

  const relicGeo = new THREE.SphereGeometry(0.48, 20, 20);
  geometriesToDispose.push(relicGeo);
  const relicOrbiters: Array<{ pivot: THREE.Group; speed: number }> = [];
  [7.8, 11.4, 14.5].forEach((r, idx) => {
    const p = new THREE.Group();
    const m = new THREE.Mesh(relicGeo, idx === 1 ? pulsarBMat : pulsarAMat);
    m.position.set(r, (idx - 1) * 0.9, 0);
    p.add(m);
    p.rotation.y = idx * 2.1;
    nebulaGroup.add(p);
    relicOrbiters.push({ pivot: p, speed: 0.55 - idx * 0.14 });
  });

  const nebulaEntity: InspectableEntity = {
    id: 'cluster-nebula-nexus',
    name: 'Nebula Nexus',
    kind: 'Star Cluster',
    subtitle: 'Perseus Arm Binary Pulsar Well',
    clusterId: 'nebula-nexus',
    metrics: [
      { label: 'Distance', value: '41,200 ly' },
      { label: 'Binary Period', value: '6.42 hr' },
      { label: 'Conduit Link', value: 'Gevurah / Binah' },
    ],
  };
  pulsarA.userData.inspectEntity = nebulaEntity;
  pulsarB.userData.inspectEntity = nebulaEntity;
  interactables.push(pulsarA, pulsarB);
  group.add(nebulaGroup);

  // =========================================================================
  // 5. Aether Crown Cluster (Hyper-Giant + Astrolabe Rings + Satellites)
  // =========================================================================
  const crownGroup = new THREE.Group();
  crownGroup.position.set(...AETHER_CROWN_CENTER);

  const hyperGeo = new THREE.SphereGeometry(2.1, 32, 32);
  const astrolabe1Geo = new THREE.TorusGeometry(4.6, 0.12, 12, 64);
  const astrolabe2Geo = new THREE.TorusGeometry(6.2, 0.09, 12, 72);
  const astrolabe3Geo = new THREE.TorusGeometry(7.9, 0.06, 10, 84);
  geometriesToDispose.push(hyperGeo, astrolabe1Geo, astrolabe2Geo, astrolabe3Geo);

  const hyperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f0f9ff'),
    emissive: new THREE.Color('#38bdf8'),
    emissiveIntensity: 2.6,
    roughness: 0.1,
  });
  const astrolabeGoldMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f59e0b'),
    metalness: 0.92,
    roughness: 0.18,
    emissive: new THREE.Color('#78350f'),
    emissiveIntensity: 0.35,
  });
  materialsToDispose.push(hyperMat, astrolabeGoldMat);

  const hyperStar = new THREE.Mesh(hyperGeo, hyperMat);
  crownGroup.add(hyperStar);

  const astro1 = new THREE.Mesh(astrolabe1Geo, astrolabeGoldMat);
  astro1.rotation.set(0.6, 0.2, 0);
  const astro2 = new THREE.Mesh(astrolabe2Geo, metalCollarMat);
  astro2.rotation.set(-0.4, 0.8, 0.3);
  const astro3 = new THREE.Mesh(astrolabe3Geo, accretionMat);
  astro3.rotation.set(Math.PI / 2, 0.25, 0);
  crownGroup.add(astro1, astro2, astro3);

  const crownSpriteMat = new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color('#7dd3fc'),
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  materialsToDispose.push(crownSpriteMat);
  const crownSprite = new THREE.Sprite(crownSpriteMat);
  crownSprite.scale.set(20, 20, 1);
  crownGroup.add(crownSprite);

  const crownEntity: InspectableEntity = {
    id: 'cluster-aether-crown',
    name: 'Aether Crown',
    kind: 'Star Cluster',
    subtitle: 'Zenith O-Type Hyper-Giant Sanctuary',
    clusterId: 'aether-crown',
    metrics: [
      { label: 'Distance', value: '58,900 ly' },
      { label: 'Luminosity', value: '420,000 L☉' },
      { label: 'Conduit Link', value: 'Keter / Chokhmah' },
    ],
  };
  hyperStar.userData.inspectEntity = crownEntity;
  interactables.push(hyperStar);
  group.add(crownGroup);

  return {
    group,
    interactables,
    update(particleTime, realTime, palette, particleScale, showParticles, pixelRatio) {
      galaxyPoints.visible = showParticles;
      vortexPoints.visible = showParticles;

      _cCore.set(palette.coreColor);
      _cMid.set(palette.midColor);
      _cOuter.set(palette.outerColor);
      _cCrown.set(palette.conduitColor);

      galaxyUniforms.uTime.value = particleTime;
      galaxyUniforms.uPixelRatio.value = pixelRatio;
      galaxyUniforms.uParticleScale.value = particleScale;
      galaxyUniforms.uCoreColor.value.lerp(_cCore, 0.08);
      galaxyUniforms.uMidColor.value.lerp(_cMid, 0.08);
      galaxyUniforms.uOuterColor.value.lerp(_cOuter, 0.08);

      vortexUniforms.uTime.value = particleTime;
      vortexUniforms.uPixelRatio.value = pixelRatio;
      vortexUniforms.uParticleScale.value = particleScale;
      vortexUniforms.uColorA.value.lerp(_cCrown, 0.08);
      vortexUniforms.uColorB.value.lerp(_cCore, 0.08);

      // Binary pulsar & Aether crown kinematics
      binaryPivot.rotation.y = realTime * 1.15;
      accretionMesh.rotation.z = -realTime * 0.28;
      nebulaOuterRing.rotation.z = realTime * 0.14;
      for (let i = 0; i < relicOrbiters.length; i++) {
        relicOrbiters[i].pivot.rotation.y += 0.008 * relicOrbiters[i].speed;
      }

      hyperMat.emissive.lerp(_cMid, 0.06);
      crownSpriteMat.color.lerp(_cCrown, 0.06);
      astro1.rotation.y = realTime * 0.42;
      astro1.rotation.x = 0.6 + Math.sin(realTime * 0.3) * 0.15;
      astro2.rotation.z = -realTime * 0.3;
      astro3.rotation.z = realTime * 0.22;
    },
    dispose() {
      geometriesToDispose.forEach((g) => g.dispose());
      materialsToDispose.forEach((m) => m.dispose());
    },
  };
}
