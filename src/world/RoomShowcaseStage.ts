import * as THREE from 'three';
import {
  createToyBlockTexture,
  createToyRugTexture,
  createWallWallpaperTexture,
  createWoodFloorTexture,
} from '../graphics/ProceduralTextures';

export class RoomShowcaseStage {
  public readonly group = new THREE.Group();
  public readonly turntableTopY = 0.16;
  private readonly ringMesh: THREE.Mesh;

  constructor() {
    this.group.name = 'room_showcase_stage';
    this.buildRoomBase();
    this.buildGiantDecorations();
    this.ringMesh = this.buildTurntable();
  }

  private buildRoomBase(): void {
    // Piso amplo de madeira quente estilo quarto infantil
    const woodTex = createWoodFloorTexture(14, 14);
    const floorMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.56,
      metalness: 0.04,
    });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(56, 1, 56), floorMat);
    floor.position.set(0, -0.5, 0);
    floor.receiveShadow = true;
    this.group.add(floor);

    // Tapete colorido de quarto infantil abaixo do pedestal
    const rugTex = createToyRugTexture();
    const rugMat = new THREE.MeshStandardMaterial({
      map: rugTex,
      roughness: 0.92,
      metalness: 0.0,
    });
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(13, 13), rugMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.012, 0);
    rug.receiveShadow = true;
    this.group.add(rug);

    // Parede ao fundo com papel listrado e estrelinhas + rodape branco
    const wallTex = createWallWallpaperTexture();
    const wallMat = new THREE.MeshStandardMaterial({
      map: wallTex,
      roughness: 0.92,
      metalness: 0.0,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(56, 20, 0.8), wallMat);
    backWall.position.set(0, 10, -10.5);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    const trimMat = new THREE.MeshStandardMaterial({
      color: '#fff9ed',
      roughness: 0.45,
      metalness: 0.02,
    });
    const baseboard = new THREE.Mesh(new THREE.BoxGeometry(56, 1.1, 0.35), trimMat);
    baseboard.position.set(0, 0.55, -9.95);
    baseboard.receiveShadow = true;
    baseboard.castShadow = true;
    this.group.add(baseboard);
  }

  private buildTurntable(): THREE.Mesh {
    const podiumGroup = new THREE.Group();
    podiumGroup.name = 'garagem_turntable';

    // Base escura arredondada tipo pista de garagem de brinquedo
    const baseMat = new THREE.MeshStandardMaterial({
      color: '#253244',
      roughness: 0.36,
      metalness: 0.25,
    });
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.78, 1.94, this.turntableTopY, 48),
      baseMat,
    );
    base.position.y = this.turntableTopY / 2;
    base.castShadow = true;
    base.receiveShadow = true;
    podiumGroup.add(base);

    // Superficie superior com leve brilho e circulo azul Toy
    const deckCanvas = document.createElement('canvas');
    deckCanvas.width = 512;
    deckCanvas.height = 512;
    const ctx = deckCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#33465e';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 24;
      ctx.beginPath();
      ctx.arc(256, 256, 224, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.lineWidth = 8;
      ctx.setLineDash([28, 22]);
      ctx.beginPath();
      ctx.arc(256, 256, 178, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Faixa quadriculada frontal sutil
      const sq = 22;
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#1e2a3a';
        ctx.fillRect(256 - 3 * sq + i * sq, 405, sq, sq);
        ctx.fillStyle = i % 2 === 1 ? '#ffffff' : '#1e2a3a';
        ctx.fillRect(256 - 3 * sq + i * sq, 405 + sq, sq, sq);
      }
    }
    const deckTex = new THREE.CanvasTexture(deckCanvas);
    deckTex.colorSpace = THREE.SRGBColorSpace;
    deckTex.anisotropy = 8;
    const deckMat = new THREE.MeshStandardMaterial({
      map: deckTex,
      roughness: 0.34,
      metalness: 0.14,
    });
    const deck = new THREE.Mesh(
      new THREE.CircleGeometry(1.74, 48),
      deckMat,
    );
    deck.rotation.x = -Math.PI / 2;
    deck.position.y = this.turntableTopY + 0.004;
    deck.receiveShadow = true;
    podiumGroup.add(deck);

    // Aro amarelo luminoso Toy em volta do pedestal
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#ffd23f',
      roughness: 0.24,
      metalness: 0.20,
    });
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.86, 0.06, 16, 48),
      ringMat,
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.055;
    ring.castShadow = true;
    ring.receiveShadow = true;
    podiumGroup.add(ring);

    this.group.add(podiumGroup);
    return ring;
  }

  private buildGiantDecorations(): void {
    // Livros gigantes no fundo esquerdo dando sensacao de escala miniatura
    const book1 = this.createGiantBook('#ff4d4d', '#fff4d9', 2.8, 0.65, 3.8);
    book1.position.set(-5.8, 0.325, -4.8);
    book1.rotation.y = 0.35;
    this.group.add(book1);

    const book2 = this.createGiantBook('#2ed573', '#fff4d9', 2.4, 0.55, 3.2);
    book2.position.set(-5.6, 0.925, -4.6);
    book2.rotation.y = -0.18;
    this.group.add(book2);

    // Bloquinhos ABC decorativos no fundo direito
    const blocks: Array<{ l: string; bg: string; b: string; x: number; y: number; z: number; ry: number }> = [
      { l: 'T', bg: '#ff5252', b: '#c41e3a', x: 5.2, y: 0.55, z: -4.8, ry: -0.25 },
      { l: 'O', bg: '#ffd23f', b: '#d98a00', x: 6.3, y: 0.55, z: -4.4, ry: 0.18 },
      { l: 'Y', bg: '#2d9cff', b: '#115da8', x: 5.7, y: 1.65, z: -4.6, ry: 0.42 },
    ];
    const geo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
    for (const item of blocks) {
      const mat = new THREE.MeshStandardMaterial({
        map: createToyBlockTexture(item.l, item.bg, item.b),
        roughness: 0.36,
        metalness: 0.04,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(item.x, item.y, item.z);
      mesh.rotation.y = item.ry;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }

    // Bolinha de borracha gigante encostada no fundo
    const ballMat = new THREE.MeshPhysicalMaterial({
      color: '#ff3b5c',
      roughness: 0.15,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.95, 28, 22), ballMat);
    ball.position.set(-2.2, 0.95, -5.0);
    ball.castShadow = true;
    ball.receiveShadow = true;
    this.group.add(ball);
  }

  private createGiantBook(
    coverColor: string,
    pageColor: string,
    w: number,
    h: number,
    d: number,
  ): THREE.Group {
    const group = new THREE.Group();
    const coverMat = new THREE.MeshStandardMaterial({
      color: coverColor,
      roughness: 0.34,
      metalness: 0.06,
    });
    const pageMat = new THREE.MeshStandardMaterial({
      color: pageColor,
      roughness: 0.85,
      metalness: 0.0,
    });

    const pages = new THREE.Mesh(new THREE.BoxGeometry(w - 0.14, h - 0.12, d - 0.12), pageMat);
    pages.position.x = 0.04;
    pages.castShadow = true;
    pages.receiveShadow = true;
    group.add(pages);

    const topCover = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), coverMat);
    topCover.position.y = h / 2 - 0.04;
    topCover.castShadow = true;
    topCover.receiveShadow = true;
    group.add(topCover);

    const bottomCover = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), coverMat);
    bottomCover.position.y = -h / 2 + 0.04;
    bottomCover.castShadow = true;
    bottomCover.receiveShadow = true;
    group.add(bottomCover);

    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, d), coverMat);
    spine.position.x = -w / 2 + 0.05;
    spine.castShadow = true;
    spine.receiveShadow = true;
    group.add(spine);

    return group;
  }

  public update(elapsed: number): void {
    // Pulso super sutil no aro amarelo do pedestal
    this.ringMesh.scale.setScalar(1 + Math.sin(elapsed * 2.0) * 0.004);
  }
}
