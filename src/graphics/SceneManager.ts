import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type AspectMode = 'portrait' | 'landscape';

export class SceneManager {
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly sunLight: THREE.DirectionalLight;
  private readonly canvas: HTMLCanvasElement;
  private readonly pmremGenerator: THREE.PMREMGenerator;
  private readonly envTarget: THREE.WebGLRenderTarget;
  private readonly resizeObserver: ResizeObserver;
  private aspectMode: AspectMode = 'portrait';

  private orbitYaw = 0.52;
  private orbitPitch = 0.36;
  private orbitDistance = 12.2;
  private readonly orbitTarget = new THREE.Vector3(0, 1.4, 0.4);
  private shakeIntensity = 0;
  private skyDome!: THREE.Mesh;
  private skyMat!: THREE.ShaderMaterial;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.scene = new THREE.Scene();

    // Atmosfera ensolarada e acolhedora estilo Pixar / Toy Story
    this.scene.background = new THREE.Color('#bde5ff');
    this.scene.fog = new THREE.FogExp2('#e9f5ff', 0.0055);

    this.camera = new THREE.PerspectiveCamera(58, 9 / 16, 0.1, 180);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    // Reflexos PBR realistas para plásticos brilhantes e madeira envernizada
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envTarget = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envTarget.texture;
    this.scene.environmentIntensity = 0.65;

    this.sunLight = this.setupLights();
    this.skyDome = this.addSkyDome();

    this.resizeObserver = new ResizeObserver(() => this.resize());
    if (this.canvas.parentElement) {
      this.resizeObserver.observe(this.canvas.parentElement);
    }
    window.addEventListener('resize', this.handleWindowResize);

    this.resize();
    this.applyOrbitCamera();
  }

  private setupLights(): THREE.DirectionalLight {
    // Luz ambiente suave: céu azulado + rebote quente da madeira
    const hemi = new THREE.HemisphereLight('#d6f0ff', '#f7b979', 0.68);
    hemi.position.set(0, 20, 0);
    this.scene.add(hemi);

    // Luz solar principal entrando pela janela do quarto
    const sun = new THREE.DirectionalLight('#fff2d1', 1.85);
    sun.position.set(11, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 2;
    sun.shadow.camera.far = 48;
    const d = 14;
    sun.shadow.camera.left = -d;
    sun.shadow.camera.right = d;
    sun.shadow.camera.top = d;
    sun.shadow.camera.bottom = -d;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    this.scene.add(sun);

    // Luz de preenchimento fria no lado oposto para destacar curvas dos brinquedos
    const fill = new THREE.DirectionalLight('#9ad1ff', 0.55);
    fill.position.set(-10, 7, -8);
    this.scene.add(fill);

    return sun;
  }

  private addSkyDome(): THREE.Mesh {
    const skyGeo = new THREE.SphereGeometry(120, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      fog: false,
      uniforms: {
        topColor: { value: new THREE.Color('#6ec1ff') },
        midColor: { value: new THREE.Color('#c8ecff') },
        bottomColor: { value: new THREE.Color('#fff2d6') },
      },
      vertexShader: `
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 bottomColor;
        varying vec3 vLocalPos;
        void main() {
          float h = normalize(vLocalPos).y;
          vec3 col = h >= 0.0
            ? mix(midColor, topColor, pow(clamp(h, 0.0, 1.0), 0.7))
            : mix(midColor, bottomColor, clamp(-h * 3.0, 0.0, 1.0));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.skyMat = skyMat;
    const sky = new THREE.Mesh(skyGeo, skyMat);
    sky.renderOrder = -1000;
    sky.frustumCulled = false;
    this.scene.add(sky);
    return sky;
  }

  public setAtmosphere(atmo: {
    skyTop: string;
    skyMid: string;
    skyBottom: string;
    fogColor: string;
    fogDensity: number;
    sunColor: string;
    sunIntensity: number;
    background: string;
  }): void {
    this.scene.background = new THREE.Color(atmo.background);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.set(atmo.fogColor);
      this.scene.fog.density = atmo.fogDensity;
    }
    this.sunLight.color.set(atmo.sunColor);
    this.sunLight.intensity = atmo.sunIntensity;
    this.skyMat.uniforms.topColor.value.set(atmo.skyTop);
    this.skyMat.uniforms.midColor.value.set(atmo.skyMid);
    this.skyMat.uniforms.bottomColor.value.set(atmo.skyBottom);
  }

  private readonly handleWindowResize = (): void => {
    this.resize();
  };

  public getAspectMode(): AspectMode {
    return this.aspectMode;
  }

  public addCameraShake(amount: number): void {
    this.shakeIntensity = Math.min(0.42, this.shakeIntensity + Math.max(0, amount));
  }

  public setOrbitPreset(options: {
    yaw: number;
    pitch: number;
    distance: number;
    target: THREE.Vector3;
  }): void {
    this.orbitYaw = options.yaw;
    this.orbitPitch = options.pitch;
    this.orbitDistance = options.distance;
    this.orbitTarget.copy(options.target);
    this.applyOrbitCamera();
  }

  public addOrbitOffset(deltaX: number, deltaY: number): void {
    this.orbitYaw -= deltaX * 0.008;
    this.orbitPitch = THREE.MathUtils.clamp(
      this.orbitPitch + deltaY * 0.005,
      0.14,
      0.92,
    );
  }

  public updateOrbit(deltaSeconds: number, autoRotate: boolean): void {
    if (autoRotate) {
      this.orbitYaw += deltaSeconds * 0.22;
    }
    this.applyOrbitCamera();
  }

  private applyOrbitCamera(): void {
    const distance =
      this.aspectMode === 'portrait' ? this.orbitDistance * 1.32 : this.orbitDistance * 1.06;
    const cosPitch = Math.cos(this.orbitPitch);
    const x = this.orbitTarget.x + Math.sin(this.orbitYaw) * cosPitch * distance;
    const y = this.orbitTarget.y + Math.sin(this.orbitPitch) * distance;
    const z = this.orbitTarget.z + Math.cos(this.orbitYaw) * cosPitch * distance;
    this.camera.position.set(x, y, z);
    // Desloca o ponto observado para baixo para elevar o carro inteiro acima da Oficina no mobile vertical
    const aimY = this.aspectMode === 'portrait' ? this.orbitTarget.y - 1.18 : this.orbitTarget.y - 0.52;
    this.camera.lookAt(this.orbitTarget.x, aimY, this.orbitTarget.z);
  }

  public followSunTarget(z: number): void {
    this.sunLight.position.set(11, 16, z + 10);
    this.sunLight.target.position.set(0, 0, z);
    this.sunLight.target.updateMatrixWorld();
  }

  public updateAimCamera(
    dt: number,
    pullTension: number,
    aimAngleRad: number,
  ): void {
    const isPortrait = this.aspectMode === 'portrait';
    const baseFov = isPortrait ? 60 : 48;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, baseFov, Math.min(1, dt * 8));
    this.camera.updateProjectionMatrix();

    const backDist = (isPortrait ? 8.6 : 7.6) + pullTension * 1.35;
    const height = (isPortrait ? 4.2 : 3.55) + pullTension * 0.3;
    const sideX = -Math.sin(aimAngleRad) * (1.2 + pullTension * 1.6);

    const desiredPos = new THREE.Vector3(sideX, height, -backDist);
    const desiredLook = new THREE.Vector3(
      Math.sin(aimAngleRad) * 6.0,
      isPortrait ? -0.35 : -0.15,
      6.2,
    );

    const lerpAmt = Math.min(1, dt * 7);
    this.camera.position.lerp(desiredPos, lerpAmt);
    this.camera.lookAt(desiredLook);
    this.followSunTarget(4);
  }

  public updateChaseCamera(
    dt: number,
    carPos: THREE.Vector3,
    carForward: THREE.Vector3,
    speedMs: number,
    isBoosting: boolean,
  ): void {
    const isPortrait = this.aspectMode === 'portrait';
    const speedRatio = THREE.MathUtils.clamp(speedMs / 40, 0, 1);
    const baseFov = isPortrait ? 60 : 49;
    const targetFov = baseFov + speedRatio * 9 + (isBoosting ? 5 : 0);
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, Math.min(1, dt * 6));
    this.camera.updateProjectionMatrix();

    const backDist = (isPortrait ? 6.8 : 5.6) + speedRatio * 1.1;
    const camHeight = isPortrait ? 3.55 : 2.95;

    const desiredPos = new THREE.Vector3(
      carPos.x - carForward.x * backDist * 0.45,
      Math.max(2.2, carPos.y + camHeight),
      carPos.z - backDist,
    );
    const desiredLook = new THREE.Vector3(
      carPos.x + carForward.x * 5.0,
      carPos.y + (isPortrait ? 0.5 : 0.7),
      carPos.z + 9.0,
    );

    const lerpAmt = Math.min(1, dt * 8.5);
    this.camera.position.lerp(desiredPos, lerpAmt);
    if (this.shakeIntensity > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.shakeIntensity;
      this.camera.position.y += (Math.random() - 0.5) * this.shakeIntensity * 0.85;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.15);
    } else {
      this.shakeIntensity = 0;
    }
    this.camera.lookAt(desiredLook);
    this.followSunTarget(carPos.z + 6);
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    const width = Math.max(1, parent ? parent.clientWidth : window.innerWidth);
    const height = Math.max(1, parent ? parent.clientHeight : window.innerHeight);
    const aspect = width / height;

    this.aspectMode = aspect < 0.85 ? 'portrait' : 'landscape';

    // Mobile-first vertical: abre o FOV no modo retrato para dar ótima visão de profundidade
    this.camera.fov = this.aspectMode === 'portrait' ? 60 : 48;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.applyOrbitCamera();
  }

  public render(): void {
    this.skyDome.position.copy(this.camera.position);
    this.renderer.render(this.scene, this.camera);
  }

  public dispose(): void {
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleWindowResize);
    this.envTarget.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
  }
}
