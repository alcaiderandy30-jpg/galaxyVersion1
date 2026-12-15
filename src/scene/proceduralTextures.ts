import * as THREE from 'three';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function createPlanetTexture(
  primaryHex: string,
  secondaryHex: string,
  banded: boolean,
  seed: number,
  maxAnisotropy = 4,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rand = seededRandom(seed);

  const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
  grad.addColorStop(0, secondaryHex);
  grad.addColorStop(0.5, primaryHex);
  grad.addColorStop(1, secondaryHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (banded) {
    const bandCount = 26;
    for (let i = 0; i < bandCount; i++) {
      const y = (i / bandCount) * canvas.height;
      const h = 4 + rand() * 14;
      ctx.fillStyle = i % 2 === 0 ? primaryHex : secondaryHex;
      ctx.globalAlpha = 0.22 + rand() * 0.35;
      ctx.fillRect(0, y, canvas.width, h);
    }
    // Storm ovals for gas giants
    for (let i = 0; i < 6; i++) {
      const cx = rand() * canvas.width;
      const cy = 40 + rand() * (canvas.height - 80);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 14 + rand() * 22, 6 + rand() * 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = secondaryHex;
      ctx.globalAlpha = 0.45;
      ctx.fill();
    }
  } else {
    // Continents / crater patches
    for (let i = 0; i < 42; i++) {
      const cx = rand() * canvas.width;
      const cy = rand() * canvas.height;
      const rx = 12 + rand() * 44;
      const ry = 8 + rand() * 28;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? primaryHex : secondaryHex;
      ctx.globalAlpha = 0.2 + rand() * 0.35;
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createSaturnRingTexture(maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 32;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, canvas.width, 0);
  grad.addColorStop(0.0, 'rgba(210, 185, 140, 0.0)');
  grad.addColorStop(0.12, 'rgba(225, 200, 155, 0.45)');
  grad.addColorStop(0.32, 'rgba(244, 224, 180, 0.85)');
  grad.addColorStop(0.48, 'rgba(180, 154, 110, 0.25)'); // Cassini division
  grad.addColorStop(0.54, 'rgba(235, 210, 165, 0.82)');
  grad.addColorStop(0.82, 'rgba(205, 178, 134, 0.52)');
  grad.addColorStop(1.0, 'rgba(180, 154, 110, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBrushedMetalRoughnessMap(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#555555';
  ctx.fillRect(0, 0, 256, 256);

  const rand = seededRandom(909);
  for (let y = 0; y < 256; y += 2) {
    const lum = Math.floor(65 + rand() * 75);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createRadialGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 240, 210, 0.72)');
  grad.addColorStop(0.5, 'rgba(140, 200, 255, 0.25)');
  grad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
