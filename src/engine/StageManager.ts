import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  CameraViewId,
  CardData,
  LightingConfig,
  LightingPresetId,
  MaterialConfig,
  PresetId,
  SceneConfig,
  SceneStats,
  ShowcaseLayout,
} from '../types/card';
import { buildStudioEnvironment } from './studioEnvironment';
import {
  CustomArtworkImages,
  generateCardTextures,
  GeneratedCardTextures,
} from './proceduralTextures';
import {
  buildShowcaseGroup,
  computeGroupStats,
  disposeCardGroup,
} from './cardGeometry';

interface CameraTween {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startTime: number;
  duration: number;
}

interface RecordingState {
  startTime: number;
  durationMs: number;
  startYaw: number;
  onProgress?: (pct: number) => void;
  finish: () => void;
}

export interface StageCallbacks {
  onLightDrag?: (angle: number, elevation: number, active: boolean) => void;
}

export class StageManager {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private fillLight: THREE.HemisphereLight;
  private shadowPlane: THREE.Mesh;

  private cardPivot: THREE.Group;
  private activeCardGroup: THREE.Group | null = null;
  private activeTextures: GeneratedCardTextures | null = null;
  private activeBackdropTex: THREE.CanvasTexture | null = null;
  private lastBackdropKey = '';
  private envCache = new Map<LightingPresetId, THREE.Texture>();
  private currentEnvPreset: LightingPresetId | null = null;

  private lighting: LightingConfig;
  private sceneConfig: SceneConfig;
  private activePresetId: PresetId = 'quantum';
  private activeLayoutMode: ShowcaseLayout = 'single';
  private callbacks: StageCallbacks;

  private rafId = 0;
  private clock = new THREE.Clock();
  private sweepPhase = 0;
  private cameraTween: CameraTween | null = null;
  private resizeObserver: ResizeObserver;
  private disposed = false;

  // Hand-tilt cursor parallax state
  private pointerTarget = { x: 0, y: 0 };
  private pointerSmooth = { x: 0, y: 0 };

  // Shift+Drag direct studio lighting state
  private lightDragging = false;
  private dragStart = { x: 0, y: 0, angle: 0, elevation: 45 };

  // 360° Turntable Video Recording state
  private recordingState: RecordingState | null = null;

  constructor(
    container: HTMLElement,
    initialLighting: LightingConfig,
    initialSceneConfig: SceneConfig,
    callbacks: StageCallbacks = {}
  ) {
    this.container = container;
    this.lighting = { ...initialLighting };
    this.sceneConfig = { ...initialSceneConfig };
    this.activeLayoutMode = initialSceneConfig.layoutMode;
    this.callbacks = callbacks;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = initialLighting.exposure;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 80);
    this.camera.position.set(2.1, 0.72, 6.4);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.enablePan = true;
    this.controls.minDistance = 2.4;
    this.controls.maxDistance = 16;
    this.controls.maxPolarAngle = Math.PI * 0.92;
    this.controls.minPolarAngle = Math.PI * 0.08;
    this.controls.rotateSpeed = 0.78;
    this.controls.zoomSpeed = 0.85;

    this.controls.addEventListener('start', () => {
      this.cameraTween = null;
    });

    // Post-processing pipeline with selective specular bloom
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);

    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      initialLighting.bloomStrength,
      0.42,
      0.84
    );
    this.composer.addPass(this.bloomPass);

    const outputPass = new OutputPass();
    this.composer.addPass(outputPass);

    // Studio Light Rig
    this.keyLight = new THREE.DirectionalLight(
      new THREE.Color(initialLighting.keyColor),
      initialLighting.keyIntensity
    );
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 25;
    this.keyLight.shadow.camera.left = -5.5;
    this.keyLight.shadow.camera.right = 5.5;
    this.keyLight.shadow.camera.top = 5.5;
    this.keyLight.shadow.camera.bottom = -5.5;
    this.keyLight.shadow.bias = -0.0005;
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(
      new THREE.Color(initialLighting.rimColor),
      initialLighting.rimIntensity
    );
    this.scene.add(this.rimLight);

    this.fillLight = new THREE.HemisphereLight(0xf8fafc, 0x18181b, 0.32);
    this.scene.add(this.fillLight);

    // Subtle soft ground shadow catcher
    const shadowGeo = new THREE.PlaneGeometry(22, 22);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.24 });
    this.shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowPlane.rotation.x = -Math.PI / 2;
    this.shadowPlane.position.y = -2.35;
    this.shadowPlane.receiveShadow = true;
    this.shadowPlane.visible = initialSceneConfig.showShadow;
    this.scene.add(this.shadowPlane);

    this.cardPivot = new THREE.Group();
    this.cardPivot.name = 'CardPivot';
    this.scene.add(this.cardPivot);

    this.applyLighting(initialLighting);
    this.applySceneConfig(initialSceneConfig);

    // Bind interactive hand-tilt & Shift+Drag light events
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('pointerdown', this.onPointerDown, true);
    window.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.shiftKey && e.button === 0) {
      e.preventDefault();
      e.stopPropagation();
      this.lightDragging = true;
      this.controls.enabled = false;
      this.dragStart = {
        x: e.clientX,
        y: e.clientY,
        angle: this.lighting.lightAngle,
        elevation: this.lighting.lightElevation,
      };
      this.callbacks.onLightDrag?.(
        this.lighting.lightAngle,
        this.lighting.lightElevation,
        true
      );
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.pointerTarget.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerTarget.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    }

    if (this.lightDragging) {
      const dx = e.clientX - this.dragStart.x;
      const dy = e.clientY - this.dragStart.y;
      const nextAngle = Math.round(((this.dragStart.angle + dx * 0.65) % 360 + 360) % 360);
      const nextElev = Math.round(
        Math.max(8, Math.min(85, this.dragStart.elevation - dy * 0.35))
      );
      this.lighting.lightAngle = nextAngle;
      this.lighting.lightElevation = nextElev;
      this.updateLightRigPositions(this.sweepPhase);
      this.callbacks.onLightDrag?.(nextAngle, nextElev, true);
    }
  };

  private onPointerUp = () => {
    if (this.lightDragging) {
      this.lightDragging = false;
      this.controls.enabled = true;
      this.callbacks.onLightDrag?.(
        this.lighting.lightAngle,
        this.lighting.lightElevation,
        false
      );
    }
  };

  private onPointerLeave = () => {
    this.pointerTarget.x = 0;
    this.pointerTarget.y = 0;
  };

  private getOrCreateEnv(preset: LightingPresetId): THREE.Texture {
    const cached = this.envCache.get(preset);
    if (cached) return cached;
    const tex = buildStudioEnvironment(this.renderer, preset);
    this.envCache.set(preset, tex);
    return tex;
  }

  public updateCard(
    presetId: PresetId,
    data: CardData,
    material: MaterialConfig,
    artwork: CustomArtworkImages,
    layoutMode: ShowcaseLayout
  ): SceneStats {
    const presetChanged = this.activePresetId !== presetId;
    const layoutChanged = this.activeLayoutMode !== layoutMode;
    this.activePresetId = presetId;
    this.activeLayoutMode = layoutMode;

    if (this.activeCardGroup) {
      this.cardPivot.remove(this.activeCardGroup);
      disposeCardGroup(this.activeCardGroup);
      this.activeCardGroup = null;
    }
    if (this.activeTextures) {
      this.activeTextures.dispose();
      this.activeTextures = null;
    }

    const textures = generateCardTextures(presetId, data, material, artwork, 1024);
    const group = buildShowcaseGroup(presetId, material, textures, layoutMode);

    // Center tall lanyard cards cleanly in viewport
    const hasTallLanyard =
      (presetId === 'beyond' || presetId === 'm22' || presetId === 'esco') &&
      material.showHardware;
    group.position.y = hasTallLanyard ? (presetId === 'esco' ? -0.52 : -0.35) : 0;

    this.activeTextures = textures;
    this.activeCardGroup = group;
    this.cardPivot.add(group);

    const isTall =
      presetId === 'beyond' ||
      presetId === 'm22' ||
      presetId === 'prism' ||
      presetId === 'esco';
    this.shadowPlane.position.y =
      layoutMode === 'dual' ? -2.75 : isTall ? -2.65 : -1.95;

    if (presetChanged || layoutChanged) {
      this.setCameraView('hero');
    }

    return computeGroupStats(group, presetId, material.thickness);
  }

  private updateBackdrop(hexColor: string, useGradient: boolean) {
    const key = `${hexColor}_${useGradient}`;
    if (this.lastBackdropKey === key) return;
    this.lastBackdropKey = key;

    if (this.activeBackdropTex) {
      this.activeBackdropTex.dispose();
      this.activeBackdropTex = null;
    }

    const base = new THREE.Color(hexColor);
    if (!useGradient) {
      this.scene.background = base;
      return;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const hsl = { h: 0, s: 0, l: 0 };
    base.getHSL(hsl);

    const centerCol = new THREE.Color().setHSL(
      hsl.h,
      hsl.s,
      Math.min(0.95, hsl.l + (hsl.l < 0.2 ? 0.085 : 0.075))
    );
    const outerCol = new THREE.Color().setHSL(
      hsl.h,
      hsl.s,
      Math.max(0.01, hsl.l - (hsl.l < 0.2 ? 0.02 : 0.09))
    );

    const grad = ctx.createRadialGradient(256, 224, 24, 256, 256, 360);
    grad.addColorStop(0, `#${centerCol.getHexString()}`);
    grad.addColorStop(0.62, `#${base.getHexString()}`);
    grad.addColorStop(1, `#${outerCol.getHexString()}`);

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    this.activeBackdropTex = tex;
    this.scene.background = tex;
  }

  public applyLighting(config: LightingConfig) {
    this.lighting = { ...config };

    if (this.currentEnvPreset !== config.preset) {
      const envTex = this.getOrCreateEnv(config.preset);
      this.scene.environment = envTex;
      this.currentEnvPreset = config.preset;
    }

    this.updateBackdrop(config.backgroundColor, config.bgGradient);

    this.scene.environmentIntensity = config.envIntensity;
    this.keyLight.intensity = config.keyIntensity;
    this.keyLight.color.set(config.keyColor);

    this.rimLight.intensity = config.rimIntensity;
    this.rimLight.color.set(config.rimColor);

    this.bloomPass.strength = config.bloomStrength;
    this.renderer.toneMappingExposure = config.exposure;

    this.updateLightRigPositions(this.sweepPhase);
  }

  public applySceneConfig(config: SceneConfig) {
    this.sceneConfig = { ...config };
    this.controls.autoRotate = config.autoRotate;
    this.controls.autoRotateSpeed = config.autoRotateSpeed;
    this.shadowPlane.visible = config.showShadow;
  }

  private updateLightRigPositions(sweepOffsetRad: number) {
    const handAzShift = this.sceneConfig.handTilt ? this.pointerSmooth.x * 0.38 : 0;
    const handElShift = this.sceneConfig.handTilt ? -this.pointerSmooth.y * 0.22 : 0;

    const azRad =
      THREE.MathUtils.degToRad(this.lighting.lightAngle) + sweepOffsetRad + handAzShift;
    const elRad = THREE.MathUtils.clamp(
      THREE.MathUtils.degToRad(this.lighting.lightElevation) + handElShift,
      0.12,
      1.48
    );
    const radius = 8.5;

    const kx = Math.cos(elRad) * Math.sin(azRad) * radius;
    const ky = Math.sin(elRad) * radius;
    const kz = Math.cos(elRad) * Math.cos(azRad) * radius;
    this.keyLight.position.set(kx, ky, kz);

    const rimAz = azRad + Math.PI * 0.85;
    this.rimLight.position.set(
      Math.cos(elRad * 0.7) * Math.sin(rimAz) * radius,
      Math.sin(elRad * 0.7) * radius + 1.5,
      Math.cos(elRad * 0.7) * Math.cos(rimAz) * radius
    );

    this.scene.environmentRotation.set((elRad - 0.6) * 0.4, azRad * 0.9, 0);
  }

  public setCameraView(view: CameraViewId) {
    const isTall =
      this.activePresetId === 'beyond' ||
      this.activePresetId === 'm22' ||
      this.activePresetId === 'prism' ||
      this.activePresetId === 'esco';

    let dist = isTall ? 8.2 : 6.45;
    if (this.activePresetId === 'esco') dist = 8.9;
    if (this.activeLayoutMode === 'dual') dist *= 1.32;

    const endTarget = new THREE.Vector3(0, 0, 0);
    const endPos = new THREE.Vector3();

    switch (view) {
      case 'front':
        endPos.set(0, 0.05, dist);
        break;
      case 'back':
        endPos.set(0, 0.05, -dist);
        break;
      case 'edge':
        endPos.set(dist * 0.78, 0.35, dist * 0.24);
        break;
      case 'top':
        endPos.set(0.2, dist * 0.92, dist * 0.32);
        break;
      case 'hero':
      default:
        endPos.set(dist * 0.32, dist * 0.12, dist * 0.94);
        break;
    }

    this.cameraTween = {
      startPos: this.camera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget,
      startTime: performance.now(),
      duration: 680,
    };
  }

  public flipCardView() {
    if (this.camera.position.z >= 0) {
      this.setCameraView('back');
    } else {
      this.setCameraView('front');
    }
  }

  /**
   * Captures either a studio PNG render (with cyclorama backdrop & bloom)
   * OR a crisp alpha-cutout Transparent PNG ideal for Figma / Pitch Decks!
   */
  public captureSnapshot(options: { transparent?: boolean } = {}): string {
    if (!options.transparent) {
      this.composer.render();
      return this.renderer.domElement.toDataURL('image/png');
    }

    const prevBg = this.scene.background;
    const prevShadowVis = this.shadowPlane.visible;
    const prevClearAlpha = this.renderer.getClearAlpha();

    this.scene.background = null;
    this.shadowPlane.visible = false;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    const dataUrl = this.renderer.domElement.toDataURL('image/png');

    // Restore scene synchronously so viewport has zero flicker
    this.scene.background = prevBg;
    this.shadowPlane.visible = prevShadowVis;
    this.renderer.setClearAlpha(prevClearAlpha);
    this.composer.render();

    return dataUrl;
  }

  /**
   * Records a smooth 360° turntable showcase video (.webm) directly from WebGL canvas!
   */
  public recordTurntableVideo(options: {
    durationSec?: number;
    onProgress?: (pct: number) => void;
  }): Promise<{ blob: Blob; byteLength: number }> {
    const durationSec = options.durationSec ?? 5;
    const canvas = this.renderer.domElement;

    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) {
      return Promise.reject(
        new Error('MediaRecorder / canvas.captureStream is not supported in this browser.')
      );
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType =
      mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

    const stream = canvas.captureStream(60);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_500_000,
    });
    const chunks: BlobPart[] = [];

    return new Promise((resolve, reject) => {
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onerror = () => {
        this.recordingState = null;
        reject(new Error('Video recording failed.'));
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: mimeType });
        resolve({ blob, byteLength: blob.size });
      };

      const startYaw = this.cardPivot.rotation.y;
      recorder.start();

      this.recordingState = {
        startTime: performance.now(),
        durationMs: durationSec * 1000,
        startYaw,
        onProgress: options.onProgress,
        finish: () => {
          this.cardPivot.rotation.y = startYaw;
          this.recordingState = null;
          if (recorder.state !== 'inactive') {
            recorder.stop();
          }
        },
      };
    });
  }

  private handleResize() {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
  }

  private animate = () => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.animate);

    const delta = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;

    // Smooth cursor parallax damping for "Inspect in Hand" mode
    this.pointerSmooth.x = THREE.MathUtils.lerp(
      this.pointerSmooth.x,
      this.sceneConfig.handTilt ? this.pointerTarget.x : 0,
      0.085
    );
    this.pointerSmooth.y = THREE.MathUtils.lerp(
      this.pointerSmooth.y,
      this.sceneConfig.handTilt ? this.pointerTarget.y : 0,
      0.085
    );

    // 360° Turntable Video Recording override
    if (this.recordingState) {
      const elapsedRec = performance.now() - this.recordingState.startTime;
      const t = Math.min(1, elapsedRec / this.recordingState.durationMs);
      this.cardPivot.rotation.y = this.recordingState.startYaw + t * Math.PI * 2;
      this.updateLightRigPositions(t * Math.PI * 2 * 0.5);
      this.recordingState.onProgress?.(Math.round(t * 100));
      if (t >= 1) {
        this.recordingState.finish();
      }
    } else {
      // Gentle levitation + cursor hand-tilt
      if (this.sceneConfig.floatMotion) {
        this.cardPivot.position.y = Math.sin(elapsed * 1.45) * 0.06;
        this.cardPivot.rotation.z = Math.sin(elapsed * 0.9) * 0.01;
      } else {
        this.cardPivot.position.y = THREE.MathUtils.lerp(this.cardPivot.position.y, 0, 0.12);
        this.cardPivot.rotation.z = THREE.MathUtils.lerp(this.cardPivot.rotation.z, 0, 0.12);
      }

      if (this.sceneConfig.handTilt) {
        this.cardPivot.rotation.y = THREE.MathUtils.lerp(
          this.cardPivot.rotation.y,
          this.pointerSmooth.x * 0.28,
          0.1
        );
        this.cardPivot.rotation.x = THREE.MathUtils.lerp(
          this.cardPivot.rotation.x,
          this.pointerSmooth.y * 0.2,
          0.1
        );
        this.updateLightRigPositions(this.sweepPhase);
      } else {
        this.cardPivot.rotation.y = THREE.MathUtils.lerp(this.cardPivot.rotation.y, 0, 0.1);
        this.cardPivot.rotation.x = THREE.MathUtils.lerp(this.cardPivot.rotation.x, 0, 0.1);
      }

      // Dynamic light sweep animation across metallic surfaces
      if (this.lighting.sweepAnimate && !this.lightDragging) {
        this.sweepPhase += delta * this.lighting.sweepSpeed * 1.6;
        this.updateLightRigPositions(this.sweepPhase);
      }
    }

    // Smooth camera preset tween
    if (this.cameraTween) {
      const t = Math.min(
        1,
        (performance.now() - this.cameraTween.startTime) / this.cameraTween.duration
      );
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, ease);
      this.controls.target.lerpVectors(
        this.cameraTween.startTarget,
        this.cameraTween.endTarget,
        ease
      );
      if (t >= 1) {
        this.cameraTween = null;
      }
    }

    this.controls.update();
    this.composer.render();
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.onPointerMove);
    dom.removeEventListener('pointerleave', this.onPointerLeave);
    dom.removeEventListener('pointerdown', this.onPointerDown, true);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.controls.dispose();

    if (this.activeCardGroup) {
      disposeCardGroup(this.activeCardGroup);
    }
    if (this.activeTextures) {
      this.activeTextures.dispose();
    }
    if (this.activeBackdropTex) {
      this.activeBackdropTex.dispose();
    }
    this.envCache.forEach((tex) => tex.dispose());
    this.envCache.clear();

    this.shadowPlane.geometry.dispose();
    (this.shadowPlane.material as THREE.Material).dispose();
    this.composer.dispose();
    this.renderer.dispose();

    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
