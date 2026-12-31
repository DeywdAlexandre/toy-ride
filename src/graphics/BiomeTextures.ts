import * as THREE from 'three';

function finalize(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  anisotropy = 8,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function makeCheckerTexture(
  colorA: string,
  colorB: string,
  groutColor: string,
  repeatX: number,
  repeatY: number,
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, repeatX, repeatY);
  const half = size / 2;
  ctx.fillStyle = colorA;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = colorB;
  ctx.fillRect(half, 0, half, half);
  ctx.fillRect(0, half, half, half);
  ctx.strokeStyle = groutColor;
  ctx.lineWidth = 5;
  ctx.strokeRect(0, 0, half, half);
  ctx.strokeRect(half, 0, half, half);
  ctx.strokeRect(0, half, half, half);
  ctx.strokeRect(half, half, half, half);
  return finalize(c, repeatX, repeatY);
}

export function createKitchenTileTexture(repeatX = 10, repeatY = 58): THREE.CanvasTexture {
  return makeCheckerTexture('#fffdf7', '#b9e8f5', 'rgba(110,165,185,0.28)', repeatX, repeatY);
}

export function createKitchenWallTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, 22, 4);
  ctx.fillStyle = '#e7faf7';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = 'rgba(78, 175, 168, 0.28)';
  ctx.lineWidth = 4;
  for (let y = 0; y < size; y += 64) {
    const offset = (y / 64) % 2 === 0 ? 0 : 64;
    for (let x = -64; x < size + 64; x += 128) {
      ctx.strokeRect(x + offset, y, 128, 64);
    }
  }
  return finalize(c, 22, 4);
}

export function createSpillPuddleTexture(colorHex: string, rimHex: string): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, 1, 1);
  ctx.clearRect(0, 0, size, size);
  const blobs = [
    [128, 128, 92],
    [82, 108, 48],
    [176, 136, 52],
    [118, 180, 44],
    [152, 78, 42],
  ];
  ctx.fillStyle = rimHex;
  for (const [bx, by, r] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, r + 6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = colorHex;
  for (const [bx, by, r] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGardenGrassTexture(repeatX = 10, repeatY = 64): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, repeatX, repeatY);
  ctx.fillStyle = '#53c859';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#46b84d';
  ctx.fillRect(0, 0, size, size / 2);
  for (let i = 0; i < 140; i += 1) {
    const x = (i * 53) % size;
    const y = (i * 97) % size;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130,235,120,0.34)' : 'rgba(35,120,42,0.22)';
    ctx.fillRect(x, y, 4, 9);
  }
  return finalize(c, repeatX, repeatY);
}

export function createGardenFenceTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, 34, 1);
  ctx.fillStyle = '#73c6ff';
  ctx.fillRect(0, 0, size, size);
  for (let x = 8; x < size; x += 64) {
    ctx.fillStyle = '#c88b4b';
    ctx.fillRect(x, 38, 48, size - 38);
    ctx.fillStyle = '#b17439';
    ctx.fillRect(x + 36, 38, 12, size - 38);
    ctx.fillStyle = '#d99e5f';
    ctx.beginPath();
    ctx.moveTo(x, 38);
    ctx.lineTo(x + 24, 12);
    ctx.lineTo(x + 48, 38);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#9c602a';
  ctx.fillRect(0, 120, size, 18);
  ctx.fillRect(0, 200, size, 18);
  return finalize(c, 34, 1);
}

export function createGarageFloorTexture(repeatX = 10, repeatY = 72): THREE.CanvasTexture {
  return makeCheckerTexture('#eceff4', '#384152', 'rgba(18,24,33,0.45)', repeatX, repeatY);
}

export function createGarageWallTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, 26, 3);
  ctx.fillStyle = '#f2ede4';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#d9dfe8';
  ctx.fillRect(0, 150, size, 106);
  ctx.fillStyle = '#ff6d00';
  ctx.fillRect(0, 138, size, 18);
  ctx.fillStyle = '#263238';
  ctx.fillRect(0, 156, size, 8);
  return finalize(c, 26, 3);
}

export function createMetalRampTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return finalize(c, 1, 1);
  ctx.fillStyle = '#526173';
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = '#ffbe2e';
  ctx.lineWidth = 20;
  for (let y = 32; y < size + 64; y += 64) {
    ctx.beginPath();
    ctx.moveTo(22, y);
    ctx.lineTo(size / 2, y - 34);
    ctx.lineTo(size - 22, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffd43b';
  ctx.fillRect(0, 0, 18, size);
  ctx.fillRect(size - 18, 0, 18, size);
  return finalize(c, 1, 1);
}
