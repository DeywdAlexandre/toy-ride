import * as THREE from 'three';

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX = 1,
  repeatY = 1,
  maxAnisotropy = 8,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function createWoodFloorTexture(
  repeatX = 10,
  repeatY = 10,
): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finalizeTexture(canvas, repeatX, repeatY);

  const plankTones = ['#d89f63', '#cf9357', '#dfb078', '#c88b4f'];
  const planks = 8;
  const plankH = size / planks;

  for (let row = 0; row < planks; row += 1) {
    const y = row * plankH;
    const base = plankTones[row % plankTones.length];
    ctx.fillStyle = base;
    ctx.fillRect(0, y, size, plankH);

    // Veios sutis da madeira quente
    for (let i = 0; i < 18; i += 1) {
      const grainY = y + (i / 18) * plankH;
      const alpha = 0.05 + ((i * 37 + row * 19) % 10) * 0.006;
      ctx.fillStyle = i % 2 === 0 ? `rgba(110, 62, 24, ${alpha})` : `rgba(255, 232, 194, ${alpha})`;
      ctx.fillRect(0, grainY, size, 2.2);
    }

    // Junta horizontal entre tábuas
    ctx.fillStyle = 'rgba(84, 46, 18, 0.35)';
    ctx.fillRect(0, y, size, 3);

    // Junta vertical alternada
    const jointX = ((row * 173 + 90) % (size - 80)) + 40;
    ctx.fillRect(jointX, y, 3, plankH);
  }

  return finalizeTexture(canvas, repeatX, repeatY);
}

export function createToyRugTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finalizeTexture(canvas, 1, 1);

  ctx.fillStyle = '#2d9cff';
  ctx.fillRect(0, 0, size, size);

  // Moldura vibrante estilo tapete de quarto infantil
  ctx.strokeStyle = '#ffd23f';
  ctx.lineWidth = 36;
  ctx.strokeRect(26, 26, size - 52, size - 52);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 10;
  ctx.setLineDash([22, 14]);
  ctx.strokeRect(64, 64, size - 128, size - 128);
  ctx.setLineDash([]);

  // Pista tracejada central dando referência de escala gigante
  ctx.fillStyle = '#1e7bd9';
  ctx.fillRect(92, 92, size - 184, size - 184);

  ctx.strokeStyle = '#ff6b6b';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 118, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, 44, 0, Math.PI * 2);
  ctx.fill();

  return finalizeTexture(canvas, 1, 1);
}

export function createToyBlockTexture(
  letter: string,
  bgColor: string,
  borderColor: string,
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finalizeTexture(canvas, 1, 1);

  // Fundo madeira clara pintada
  ctx.fillStyle = '#fff3d6';
  ctx.fillRect(0, 0, size, size);

  // Borda externa colorida
  ctx.fillStyle = borderColor;
  ctx.fillRect(0, 0, size, size);

  // Painel interno arredondado
  ctx.fillStyle = bgColor;
  const pad = 26;
  const radius = 22;
  ctx.beginPath();
  ctx.roundRect(pad, pad, size - pad * 2, size - pad * 2, radius);
  ctx.fill();

  // Friso interno claro
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(pad + 10, pad + 10, size - (pad + 10) * 2, size - (pad + 10) * 2, 14);
  ctx.stroke();

  // Letra grande gravada
  ctx.font = '800 132px Fredoka, Nunito, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(20, 30, 48, 0.25)';
  ctx.fillText(letter, size / 2 + 4, size / 2 + 10);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(letter, size / 2, size / 2 + 4);

  const texture = finalizeTexture(canvas, 1, 1);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

export function createRampStripesTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finalizeTexture(canvas, 1, 1);

  ctx.fillStyle = '#ff9f1c';
  ctx.fillRect(0, 0, size, size);

  // Chevrons amarelos e brancos vibrantes
  const stripeCount = 4;
  const step = size / stripeCount;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let i = -1; i <= stripeCount + 1; i += 1) {
    const y = i * step;
    ctx.strokeStyle = i % 2 === 0 ? '#ffd23f' : '#ffffff';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(28, y + 36);
    ctx.lineTo(size / 2, y);
    ctx.lineTo(size - 28, y + 36);
    ctx.stroke();
  }

  return finalizeTexture(canvas, 1, 2);
}

export function createWallWallpaperTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finalizeTexture(canvas, 6, 2);

  ctx.fillStyle = '#bfe6ff';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#d3efff';
  ctx.fillRect(0, 0, size / 2, size);

  // Estrelinhas suaves
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  const stars = [
    [64, 64],
    [192, 192],
    [64, 192],
    [192, 64],
  ];
  for (const [cx, cy] of stars) {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(canvas, 8, 2);
}

export function createGiantRulerTexture(): THREE.CanvasTexture {
  const width = 256;
  const height = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return finalizeTexture(canvas, 1, 1);

  // Madeira clara amarelada de regua escolar classica
  const grad = ctx.createLinearGradient(0, 0, width, 0);
  grad.addColorStop(0, '#f4d37e');
  grad.addColorStop(0.5, '#ffe39c');
  grad.addColorStop(1, '#ecc566');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Faixa central sutil guiando a linha do carro
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(width * 0.34, 0, width * 0.32, height);

  // Marcacoes de centimetros e milimetros nas duas bordas
  ctx.fillStyle = '#3b2816';
  const totalTicks = 60;
  for (let i = 0; i <= totalTicks; i += 1) {
    const y = (i / totalTicks) * height;
    const isMajor = i % 10 === 0;
    const isMid = i % 5 === 0 && !isMajor;
    const tickW = isMajor ? 56 : isMid ? 38 : 22;
    const tickH = isMajor ? 6 : 3;

    ctx.fillRect(0, y, tickW, tickH);
    ctx.fillRect(width - tickW, y, tickW, tickH);

    if (isMajor && i > 0 && i < totalTicks) {
      const num = `${Math.round((i / totalTicks) * 30)}`;
      ctx.font = '800 42px Fredoka, Nunito, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#4a3118';
      ctx.fillText(num, width * 0.5, y);
      ctx.fillStyle = '#3b2816';
    }
  }

  // Bordas finas de contorno escuro
  ctx.strokeStyle = '#9b6f2a';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, width - 8, height - 8);

  const tex = finalizeTexture(canvas, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
