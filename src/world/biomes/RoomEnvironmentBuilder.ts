import * as THREE from 'three';
import {
  createToyRugTexture,
  createWallWallpaperTexture,
  createWoodFloorTexture,
} from '../../graphics/ProceduralTextures';
import type { PhysicsBodyBinding, PhysicsWorld } from '../../physics/PhysicsWorld';

export const ROOM_TRACK_LENGTH = 250;
export const ROOM_FLOOR_W = 44;
export const ROOM_RAIL_X = 7.4;
export const ROOM_FINISH_Z = 200;

export function cloneCrayonWithColor(
  proto: THREE.Group,
  colorHex: string,
): THREE.Group {
  const clone = proto.clone(true);
  const color = new THREE.Color(colorHex);
  clone.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const mat = child.material;
    if (
      mat instanceof THREE.MeshStandardMaterial &&
      mat.name.includes('crayon_body')
    ) {
      const clonedMat = mat.clone();
      clonedMat.color.copy(color);
      child.material = clonedMat;
    }
  });
  return clone;
}

function createGiantBook(
  coverColor: string,
  w: number,
  h: number,
  d: number,
): THREE.Group {
  const g = new THREE.Group();
  const coverMat = new THREE.MeshStandardMaterial({
    color: coverColor,
    roughness: 0.34,
  });
  const pageMat = new THREE.MeshStandardMaterial({
    color: '#fff4d9',
    roughness: 0.85,
  });
  const pages = new THREE.Mesh(
    new THREE.BoxGeometry(w - 0.2, h - 0.18, d - 0.2),
    pageMat,
  );
  const top = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), coverMat);
  top.position.y = h / 2 - 0.07;
  const bot = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), coverMat);
  bot.position.y = -h / 2 + 0.07;
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, d), coverMat);
  spine.position.x = -w / 2 + 0.09;
  pages.castShadow = top.castShadow = spine.castShadow = true;
  pages.receiveShadow = top.receiveShadow = bot.receiveShadow = true;
  g.add(pages, top, bot, spine);
  return g;
}

export function buildRoomShell(
  group: THREE.Group,
  physics: PhysicsWorld,
  staticBindings: PhysicsBodyBinding[],
): void {
  const woodMat = new THREE.MeshStandardMaterial({
    map: createWoodFloorTexture(14, 48),
    roughness: 0.56,
    metalness: 0.04,
  });
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_FLOOR_W, 1.0, ROOM_TRACK_LENGTH),
    woodMat,
  );
  floor.position.set(0, -0.5, 108);
  floor.receiveShadow = true;
  group.add(floor);
  staticBindings.push(
    physics.addStaticBox(
      { x: 10.5, y: 0.5, z: ROOM_TRACK_LENGTH / 2 },
      { x: 0, y: -0.5, z: 108 },
      undefined,
      0.52,
      0.06,
    ),
  );

  // Tapete colorido Toy na largada do estilingue
  const rug = new THREE.Mesh(
    new THREE.PlaneGeometry(12.2, 12.2),
    new THREE.MeshStandardMaterial({ map: createToyRugTexture(), roughness: 0.9 }),
  );
  rug.rotation.x = -Math.PI / 2;
  rug.position.set(0, 0.012, 1.8);
  rug.receiveShadow = true;
  group.add(rug);

  // Paredes do quarto com papel de estrelinhas e rodape branco gigante
  const wallMat = new THREE.MeshStandardMaterial({
    map: createWallWallpaperTexture(),
    roughness: 0.92,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: '#fff9ed',
    roughness: 0.48,
  });
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 22, ROOM_TRACK_LENGTH),
      wallMat,
    );
    wall.position.set(side * 20.5, 11, 108);
    wall.receiveShadow = true;
    group.add(wall);

    const baseboard = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 2.2, ROOM_TRACK_LENGTH),
      trimMat,
    );
    baseboard.position.set(side * 19.8, 1.1, 108);
    baseboard.receiveShadow = true;
    group.add(baseboard);
  }

  // Parede ao fundo apos a chegada para fechar o quarto
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM_FLOOR_W, 24, 1.2),
    wallMat,
  );
  backWall.position.set(0, 12, 232);
  group.add(backWall);
}

export function buildDistanceMarkers(group: THREE.Group): void {
  for (const dist of [25, 50, 75, 100, 125, 150, 175]) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 512, 128);
      ctx.fillStyle = '#2d9cff';
      ctx.fillRect(0, 14, 512, 100);
      ctx.fillStyle = '#ffd23f';
      ctx.font = '800 68px Fredoka, Nunito, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${dist} m`, 256, 66);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(14.0, 2.2),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48 }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.018, dist);
    strip.receiveShadow = true;
    group.add(strip);
  }
}

export function buildFinishArch(group: THREE.Group): void {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const size = 32;
    for (let y = 0; y < 4; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#1e2a3a';
        ctx.fillRect(x * size, y * size, size, size);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const strip = new THREE.Mesh(
    new THREE.PlaneGeometry(14.4, 3.2),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
  );
  strip.rotation.x = -Math.PI / 2;
  strip.position.set(0, 0.022, ROOM_FINISH_Z);
  strip.receiveShadow = true;
  group.add(strip);

  const pillarMat = new THREE.MeshStandardMaterial({
    color: '#ff4d4d',
    roughness: 0.28,
  });
  const barMat = new THREE.MeshStandardMaterial({
    color: '#ffd23f',
    roughness: 0.25,
  });
  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.40, 5.8, 20),
      pillarMat,
    );
    p.position.set(side * 7.0, 2.9, ROOM_FINISH_Z);
    p.castShadow = true;
    group.add(p);
  }
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(15.2, 1.0, 0.78), barMat);
  topBar.position.set(0, 5.6, ROOM_FINISH_Z);
  topBar.castShadow = true;
  group.add(topBar);
}

export function buildSideRailsAndGiantDecor(
  group: THREE.Group,
  physics: PhysicsWorld,
  staticBindings: PhysicsBodyBinding[],
  crayonProto: THREE.Group,
  diceProto: THREE.Group,
): void {
  const railMatA = new THREE.MeshStandardMaterial({
    color: '#ff8c2b',
    roughness: 0.34,
  });
  const railMatB = new THREE.MeshStandardMaterial({
    color: '#fff8e8',
    roughness: 0.42,
  });

  for (const side of [-1, 1]) {
    staticBindings.push(
      physics.addStaticBox(
        { x: 0.45, y: 1.8, z: ROOM_TRACK_LENGTH / 2 },
        { x: side * (ROOM_RAIL_X + 0.45), y: 1.8, z: 108 },
        undefined,
        0.1,
        0.35,
      ),
    );
    const segments = 24;
    const segLen = ROOM_TRACK_LENGTH / segments;
    for (let i = 0; i < segments; i += 1) {
      const rail = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.65, segLen - 0.14),
        i % 2 === 0 ? railMatA : railMatB,
      );
      rail.position.set(
        side * (ROOM_RAIL_X + 0.28),
        0.325,
        -17 + i * segLen + segLen / 2,
      );
      rail.castShadow = true;
      rail.receiveShadow = true;
      group.add(rail);
    }
  }

  // Pilhas de livros gigantes decorativos ao longo do quarto
  const bookColors = ['#ff4d4d', '#2ed573', '#2d9cff', '#ff8c2b', '#9b59ff', '#ffd23f'];
  for (let i = 0; i < 8; i += 1) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = 18 + i * 24;
    const b1 = createGiantBook(bookColors[i % bookColors.length], 5.2, 1.4, 7.2);
    b1.position.set(side * 12.6, 0.7, z);
    b1.rotation.y = side * 0.22;
    group.add(b1);

    const b2 = createGiantBook(bookColors[(i + 2) % bookColors.length], 4.4, 1.2, 6.2);
    b2.position.set(side * 12.4, 2.0, z + 0.4);
    b2.rotation.y = -side * 0.14;
    group.add(b2);
  }

  // Dados gigantes e giz de cera decorativos nas laterais distantes
  const giantColors = ['#2ed573', '#9b59ff', '#ff4d4d', '#2d9cff'];
  for (let i = 0; i < 4; i += 1) {
    const side = i % 2 === 0 ? 1 : -1;
    const crayon = cloneCrayonWithColor(crayonProto, giantColors[i]);
    crayon.scale.setScalar(1.45);
    crayon.position.set(side * 11.4, 0, 32 + i * 44);
    crayon.rotation.y = side * 1.1;
    group.add(crayon);

    const bigDie = diceProto.clone(true);
    bigDie.scale.setScalar(1.9);
    bigDie.position.set(-side * 11.8, 1.33, 62 + i * 38);
    bigDie.rotation.y = 0.4 * i;
    group.add(bigDie);
  }
}

export function createRecordFlag(): THREE.Group {
  const flagGroup = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 4.6, 14),
    new THREE.MeshStandardMaterial({
      color: '#ffd23f',
      roughness: 0.28,
      metalness: 0.3,
    }),
  );
  pole.position.y = 2.3;
  pole.castShadow = true;
  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 1.0, 0.08),
    new THREE.MeshStandardMaterial({ color: '#ff3b4e', roughness: 0.3 }),
  );
  flag.position.set(-0.9, 4.0, 0);
  flag.castShadow = true;
  flagGroup.add(pole, flag);
  flagGroup.visible = false;
  return flagGroup;
}
