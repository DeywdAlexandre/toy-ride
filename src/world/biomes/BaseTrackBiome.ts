import * as THREE from 'three';
import type { PhysicsBodyBinding, PhysicsWorld } from '../../physics/PhysicsWorld';
import type { TrackCollectibles } from '../../entities/TrackCollectibles';
import { createToyBlockTexture } from '../../graphics/ProceduralTextures';
import type { BiomeSpec } from '../BiomeCatalog';
import { addBuntingArches, addCenterLaneRibbon, addRampApproachStrip } from './TrackPolishBuilder';

export interface DynamicSpawn {
  mesh: THREE.Object3D;
  kind: 'box' | 'sphere';
  halfExtents?: { x: number; y: number; z: number };
  radius?: number;
  position: { x: number; y: number; z: number };
  mass: number;
  friction: number;
  restitution: number;
  yaw?: number;
}

export interface SlipZone {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
}

export const TRACK_RAIL_X = 7.4;

export abstract class BaseTrackBiome {
  public readonly spec: BiomeSpec;
  public readonly group = new THREE.Group();
  public readonly collectibles: TrackCollectibles;
  protected readonly physics: PhysicsWorld;
  protected readonly staticBindings: PhysicsBodyBinding[] = [];
  protected readonly dynamicBindings: PhysicsBodyBinding[] = [];
  protected readonly dynamicSpawns: DynamicSpawn[] = [];
  protected readonly slipZones: SlipZone[] = [];
  protected readonly blockGeo = new THREE.BoxGeometry(0.95, 0.95, 0.95);
  protected readonly blockMats: THREE.MeshStandardMaterial[] = [];
  protected readonly recordFlagGroup: THREE.Group;

  protected constructor(
    spec: BiomeSpec,
    physics: PhysicsWorld,
    collectibles: TrackCollectibles,
  ) {
    this.spec = spec;
    this.physics = physics;
    this.collectibles = collectibles;
    this.group.name = `biome_${spec.id}`;
    this.group.add(collectibles.group);

    const palette = [
      { l: 'T', bg: '#ff5252', b: '#c41e3a' },
      { l: 'O', bg: '#ffd23f', b: '#d98a00' },
      { l: 'Y', bg: '#2d9cff', b: '#115da8' },
      { l: 'R', bg: '#2ed573', b: '#168746' },
      { l: 'I', bg: '#ff8c2b', b: '#bd5200' },
      { l: 'D', bg: '#9b59ff', b: '#6125b8' },
    ];
    for (const item of palette) {
      this.blockMats.push(
        new THREE.MeshStandardMaterial({
          map: createToyBlockTexture(item.l, item.bg, item.b),
          roughness: 0.36,
          metalness: 0.04,
        }),
      );
    }

    this.recordFlagGroup = this.createRecordFlag();
    this.group.add(this.recordFlagGroup);
  }

  protected buildShell(
    floorMat: THREE.Material,
    wallMat: THREE.Material,
    baseboardColor: string,
    startMat: THREE.Material,
  ): void {
    const finishZ = this.spec.finishZ;
    const totalLen = finishZ + 56;
    const centerZ = totalLen / 2 - 18;

    const floor = new THREE.Mesh(new THREE.BoxGeometry(44, 1.0, totalLen), floorMat);
    floor.position.set(0, -0.5, centerZ);
    floor.receiveShadow = true;
    this.group.add(floor);
    this.staticBindings.push(
      this.physics.addStaticBox(
        { x: 10.5, y: 0.5, z: totalLen / 2 },
        { x: 0, y: -0.5, z: centerZ },
        undefined,
        0.52,
        0.05,
      ),
    );

    const rug = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 12.2), startMat);
    rug.rotation.x = -Math.PI / 2;
    rug.position.set(0, 0.014, 1.8);
    rug.receiveShadow = true;
    this.group.add(rug);

    const trimMat = new THREE.MeshStandardMaterial({ color: baseboardColor, roughness: 0.48 });
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(1.0, 22, totalLen), wallMat);
      wall.position.set(side * 20.5, 11, centerZ);
      wall.receiveShadow = true;
      this.group.add(wall);

      const baseboard = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.2, totalLen), trimMat);
      baseboard.position.set(side * 19.8, 1.1, centerZ);
      baseboard.receiveShadow = true;
      this.group.add(baseboard);
    }

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(44, 24, 1.2), wallMat);
    backWall.position.set(0, 12, finishZ + 34);
    this.group.add(backWall);
  }

  protected buildSideRails(colorA: string, colorB: string): void {
    const matA = new THREE.MeshStandardMaterial({ color: colorA, roughness: 0.34 });
    const matB = new THREE.MeshStandardMaterial({ color: colorB, roughness: 0.34 });
    const railEnd = this.spec.finishZ + 20;
    const segLen = 8;

    for (const side of [-1, 1]) {
      for (let z = -10, idx = 0; z < railEnd; z += segLen, idx += 1) {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.82, segLen - 0.14),
          idx % 2 === 0 ? matA : matB,
        );
        rail.position.set(side * TRACK_RAIL_X, 0.41, z + segLen / 2);
        rail.castShadow = true;
        rail.receiveShadow = true;
        this.group.add(rail);
      }
      this.staticBindings.push(
        this.physics.addStaticBox(
          { x: 0.32, y: 1.5, z: (railEnd + 16) / 2 },
          { x: side * TRACK_RAIL_X, y: 1.5, z: (railEnd - 10) / 2 },
          undefined,
          0.08,
          0.25,
        ),
      );
    }
  }

  protected buildDistanceMarkers(accentColor: string): void {
    for (let dist = 25; dist < this.spec.finishZ; dist += 25) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 128;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, 512, 128);
        ctx.fillStyle = accentColor;
        ctx.fillRect(0, 14, 512, 100);
        ctx.fillStyle = '#ffd23f';
        ctx.font = '800 68px Fredoka, Nunito, system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${dist} m`, 256, 66);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      const strip = new THREE.Mesh(
        new THREE.PlaneGeometry(14.0, 2.2),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.48 }),
      );
      strip.rotation.x = -Math.PI / 2;
      strip.position.set(0, 0.016, dist);
      strip.receiveShadow = true;
      this.group.add(strip);
    }
    addCenterLaneRibbon(this.group, this.spec.finishZ);
    addBuntingArches(this.group, this.spec.finishZ);
  }

  protected buildFinishArch(): void {
    const z = this.spec.finishZ;
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const cell = 32;
      for (let y = 0; y < 128; y += cell) {
        for (let x = 0; x < 512; x += cell) {
          ctx.fillStyle = ((x / cell + y / cell) % 2 === 0) ? '#1e2a3a' : '#fffdf7';
          ctx.fillRect(x, y, cell, cell);
        }
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;

    const line = new THREE.Mesh(
      new THREE.PlaneGeometry(14.4, 3.0),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
    );
    line.rotation.x = -Math.PI / 2;
    line.position.set(0, 0.02, z);
    this.group.add(line);

    const postMat = new THREE.MeshStandardMaterial({ color: '#ff4d5a', roughness: 0.3 });
    for (const sx of [-6.8, 6.8]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 7.6, 16), postMat);
      post.position.set(sx, 3.8, z);
      post.castShadow = true;
      this.group.add(post);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(14.6, 1.35, 0.48),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.32 }),
    );
    banner.position.set(0, 7.3, z);
    banner.castShadow = true;
    this.group.add(banner);
  }

  /**
   * Adiciona rampa com borda frontal automaticamente embutida 4 cm abaixo do piso
   * (elimina qualquer batida ou travamento na entrada da rampa).
   */
  protected addFlushRamp(
    x: number,
    z: number,
    halfW: number,
    halfH: number,
    halfL: number,
    angleX: number,
    mats: THREE.Material[],
    customBaseY = 0,
  ): void {
    const absSin = Math.sin(Math.abs(angleX));
    const cosA = Math.cos(angleX);
    const y = customBaseY + halfL * absSin - halfH * cosA - 0.04;
    const rot = new THREE.Euler(angleX, 0, 0);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, halfH * 2, halfL * 2), mats);
    mesh.position.set(x, y, z);
    mesh.rotation.copy(rot);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
    if (angleX < 0 && customBaseY === 0) {
      addRampApproachStrip(this.group, x, z, halfW, halfL, this.spec.accentHex);
    }
    this.staticBindings.push(
      this.physics.addStaticBox({ x: halfW, y: halfH, z: halfL }, { x, y, z }, rot, 0.08, 0.02),
    );
  }

  protected addElevatedDeck(
    x: number,
    topY: number,
    z: number,
    halfW: number,
    halfH: number,
    halfL: number,
    mats: THREE.Material | THREE.Material[],
    supportColor = '#3b82f6',
  ): void {
    const y = topY - halfH;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, halfH * 2, halfL * 2), mats);
    deck.position.set(x, y, z);
    deck.castShadow = true;
    deck.receiveShadow = true;
    this.group.add(deck);
    this.staticBindings.push(
      this.physics.addStaticBox({ x: halfW, y: halfH, z: halfL }, { x, y, z }, undefined, 0.25, 0.04),
    );

    const pillarMat = new THREE.MeshStandardMaterial({ color: supportColor, roughness: 0.42 });
    const h = Math.max(0.5, topY - halfH * 2);
    for (const pz of [z - halfL * 0.42, z + halfL * 0.42]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(1.2, h, 1.8), pillarMat);
      p.position.set(x, h / 2, pz);
      p.castShadow = true;
      p.receiveShadow = true;
      this.group.add(p);
      this.staticBindings.push(
        this.physics.addStaticBox({ x: 0.6, y: h / 2, z: 0.9 }, { x, y: h / 2, z: pz }, undefined, 0.05, 0.2),
      );
    }
  }

  protected addSlipZone(x: number, z: number, halfW: number, halfL: number, tex: THREE.Texture): void {
    const puddle = new THREE.Mesh(
      new THREE.PlaneGeometry(halfW * 2.15, halfL * 2.15),
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        roughness: 0.10,
        metalness: 0.12,
        depthWrite: false,
      }),
    );
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(x, 0.022, z);
    this.group.add(puddle);
    this.slipZones.push({ x, z, halfW, halfL });
  }

  public isInSlipZone(pos: THREE.Vector3): boolean {
    if (pos.y > 0.8) return false;
    for (const s of this.slipZones) {
      if (Math.abs(pos.x - s.x) <= s.halfW && Math.abs(pos.z - s.z) <= s.halfL) {
        return true;
      }
    }
    return false;
  }

  protected addDominoLine(proto: THREE.Group, x: number, startZ: number, count: number, spacing: number): void {
    for (let i = 0; i < count; i += 1) {
      const mesh = proto.clone(true);
      this.group.add(mesh);
      this.dynamicSpawns.push({
        mesh,
        kind: 'box',
        halfExtents: { x: 0.54, y: 1.05, z: 0.15 },
        position: { x, y: 1.06, z: startZ + i * spacing },
        mass: 0.52,
        friction: 0.52,
        restitution: 0.12,
        yaw: Math.PI / 2,
      });
    }
  }

  protected addBlockTower(x: number, z: number): void {
    const rows = [
      { count: 3, y: 0.48, startX: x - 1.05 },
      { count: 2, y: 1.44, startX: x - 0.52 },
      { count: 1, y: 2.40, startX: x },
    ];
    let idx = Math.floor(z);
    for (const row of rows) {
      for (let c = 0; c < row.count; c += 1) {
        const mesh = new THREE.Mesh(this.blockGeo, this.blockMats[idx % this.blockMats.length]);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.dynamicSpawns.push({
          mesh,
          kind: 'box',
          halfExtents: { x: 0.475, y: 0.475, z: 0.475 },
          position: { x: row.startX + c * 1.05, y: row.y, z },
          mass: 0.48,
          friction: 0.45,
          restitution: 0.25,
        });
        idx += 1;
      }
    }
  }

  protected addBouncingBall(x: number, z: number, radius: number, colorHex: string): void {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(radius, 22, 16),
      new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.22, metalness: 0.06 }),
    );
    mesh.castShadow = true;
    this.group.add(mesh);
    this.dynamicSpawns.push({
      mesh,
      kind: 'sphere',
      radius,
      position: { x, y: radius + 0.05, z },
      mass: 0.9,
      friction: 0.35,
      restitution: 0.72,
    });
  }

  protected addDynamicCone(proto: THREE.Group, x: number, z: number): void {
    const mesh = proto.clone(true);
    this.group.add(mesh);
    this.dynamicSpawns.push({
      mesh,
      kind: 'box',
      halfExtents: { x: 0.50, y: 0.85, z: 0.50 },
      position: { x, y: 0.86, z },
      mass: 0.42,
      friction: 0.36,
      restitution: 0.26,
    });
  }

  private createRecordFlag(): THREE.Group {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 4.6, 12),
      new THREE.MeshStandardMaterial({ color: '#ffd43b', roughness: 0.3, metalness: 0.3 }),
    );
    pole.position.y = 2.3;
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.95, 0.08),
      new THREE.MeshStandardMaterial({ color: '#ff3b4e', roughness: 0.4 }),
    );
    flag.position.set(0.85, 4.05, 0);
    g.add(pole, flag);
    g.visible = false;
    return g;
  }

  public updateRecordFlag(bestDistance: number): void {
    if (bestDistance <= 5) {
      this.recordFlagGroup.visible = false;
      return;
    }
    this.recordFlagGroup.visible = true;
    this.recordFlagGroup.position.set(6.4, 0, Math.min(this.spec.finishZ, bestDistance));
  }

  public resetDynamicProps(): void {
    for (const b of this.dynamicBindings) this.physics.removeBinding(b);
    this.dynamicBindings.length = 0;

    for (const s of this.dynamicSpawns) {
      s.mesh.position.set(s.position.x, s.position.y, s.position.z);
      s.mesh.rotation.set(0, s.yaw ?? 0, 0);
      if (s.kind === 'sphere') {
        this.dynamicBindings.push(
          this.physics.addDynamicSphere(s.radius ?? 0.7, s.position, s.mass, s.friction, s.restitution, s.mesh),
        );
      } else {
        const binding = this.physics.addDynamicBox(
          s.halfExtents ?? { x: 0.5, y: 0.5, z: 0.5 },
          s.position,
          s.mass,
          s.friction,
          s.restitution,
          s.mesh,
        );
        if (s.yaw) {
          const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, s.yaw, 0));
          binding.body.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }, true);
        }
        this.dynamicBindings.push(binding);
      }
    }
    this.collectibles.resetRun();
  }

  public setEnabled(enabled: boolean): void {
    this.group.visible = enabled;
  }

  public dispose(): void {
    for (const b of this.staticBindings) this.physics.removeBinding(b);
    for (const b of this.dynamicBindings) this.physics.removeBinding(b);
    this.staticBindings.length = 0;
    this.dynamicBindings.length = 0;
    this.collectibles.clear();
    this.blockGeo.dispose();
    for (const m of this.blockMats) {
      m.map?.dispose();
      m.dispose();
    }
  }
}
