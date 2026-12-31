import * as THREE from 'three';

function createArrowStripTexture(accentHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const cy of [84, 174, 260]) {
      ctx.beginPath();
      ctx.moveTo(42, cy);
      ctx.lineTo(128, cy - 52);
      ctx.lineTo(214, cy);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createLaneTexture(laneColor: string, dashColor: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = laneColor;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = dashColor;
    ctx.fillRect(46, 24, 36, 118);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

export function addCenterLaneRibbon(
  group: THREE.Group,
  finishZ: number,
  laneColor = 'rgba(255,255,255,0.28)',
  dashColor = 'rgba(255,255,255,0.78)',
): void {
  const length = finishZ - 10;
  const tex = createLaneTexture(laneColor, dashColor);
  tex.repeat.set(1, Math.max(8, Math.round(length / 7.5)));
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: 0.55,
    depthWrite: false,
  });
  const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(0.95, length), mat);
  ribbon.rotation.x = -Math.PI / 2;
  ribbon.position.set(0, 0.011, 10 + length / 2);
  ribbon.receiveShadow = true;
  group.add(ribbon);
}

export function addRampApproachStrip(
  group: THREE.Group,
  x: number,
  rampCenterZ: number,
  halfW: number,
  halfL: number,
  accentHex = '#ffd43b',
): void {
  const tex = createArrowStripTexture(accentHex);
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    roughness: 0.35,
    emissive: new THREE.Color(accentHex),
    emissiveIntensity: 0.16,
    depthWrite: false,
  });
  const stripLen = 4.6;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(2.6, halfW * 1.4), stripLen), mat);
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(x, 0.02, rampCenterZ - halfL - stripLen * 0.5 + 0.3);
  group.add(strip);
}

export function addBuntingArches(
  group: THREE.Group,
  finishZ: number,
  colors = ['#ff4d5a', '#ffd43b', '#29a3fa', '#32d77b', '#ff8c2b'],
): void {
  const poleMat = new THREE.MeshStandardMaterial({ color: '#fff9ed', roughness: 0.42 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#3b4859', roughness: 0.65 });
  const flagGeo = new THREE.ConeGeometry(0.55, 1.15, 3);
  const flagMats = colors.map(
    (hex) => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.36 }),
  );

  for (let z = 50; z < finishZ - 18; z += 50) {
    const arch = new THREE.Group();
    arch.position.set(0, 0, z);

    for (const sx of [-7.9, 7.9]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.8, 10), poleMat);
      pole.position.set(sx, 3.4, 0);
      arch.add(pole);
    }

    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 16.0, 8), ropeMat);
    rope.rotation.z = Math.PI / 2;
    rope.position.set(0, 6.25, 0);
    arch.add(rope);

    const count = 9;
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const fx = THREE.MathUtils.lerp(-6.4, 6.4, t);
      const sag = Math.sin(t * Math.PI) * 0.42;
      const flag = new THREE.Mesh(flagGeo, flagMats[(i + z) % flagMats.length]);
      flag.rotation.x = Math.PI;
      flag.scale.set(1, 1, 0.18);
      flag.position.set(fx, 5.65 - sag, 0);
      arch.add(flag);
    }
    group.add(arch);
  }
}
