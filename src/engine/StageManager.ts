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
  buildCardGroup,
  buildShowcaseGroup,
  computeGroupStats,
  disposeCardGroup,
  getPhysicsLanyardConfig,
} from './cardGeometry';
import { LanyardPhysicsSystem } from './lanyardPhysics';
import { AnimatedStickerController } from './animatedSticker';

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
  private lanyardPhysics: LanyardPhysicsSystem | null = null;
  private animatedFrontSticker: AnimatedStickerController | null = null;
  private animatedStickerKey = '';
  private activeBackdropTex: THREE.CanvasTexture | null = null;
  private lastBackdropKey = '';
  private envCache = new Map<LightingPresetId, THREE.Texture>();
  private currentEnvPreset: LightingPresetId | null = null;

  private lighting: LightingConfig;
  private sceneConfig: SceneConfig;
  private activePresetId: PresetId = 'quantum';
  private activeLayoutMode: ShowcaseLayout = 'single';
  private activeHangMode = false;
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

  // Raycaster & drag plane for physical lanyard card grabbing
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private dragPlane = new THREE.Plane();
  private dragIntersect = new THREE.Vector3();
  private camDirScratch = new THREE.Vector3();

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
    this.activeHangMode =
      initialSceneConfig.hangPhysics && initialSceneConfig.layoutMode === 'single';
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
    this.keyLight.shadow.camera.left = -6.5;
    this.keyLight.shadow.camera.right = 6.5;
    this.keyLight.shadow.camera.top = 6.5;
    this.keyLight.shadow.camera.bottom = -6.5;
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
    const shadowGeo = new THREE.PlaneGeometry(24, 24);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.22 });
    this.shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    this.shadowPlane.rotation.x = -Math.PI / 2;
    this.shadowPlane.position.y = -2.45;
    this.shadowPlane.receiveShadow = true;
    this.shadowPlane.visible = initialSceneConfig.showShadow;
    this.scene.add(this.shadowPlane);

    this.cardPivot = new THREE.Group();
    this.cardPivot.name = 'CardPivot';
    this.scene.add(this.cardPivot);

    this.applyLighting(initialLighting);
    this.applySceneConfig(initialSceneConfig);

    // Bind pointer events for physical card drag, double-click flip, hand-tilt & Shift+Drag light
    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.onPointerMove);
    dom.addEventListener('pointerleave', this.onPointerLeave);
    dom.addEventListener('pointerdown', this.onPointerDown, true);
    dom.addEventListener('dblclick', this.onDoubleClick);
    window.addEventListener('pointerup', this.onPointerUp);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.animate();
  }

  private updatePointerNdc(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.pointerNdc.set(nx, ny);
    this.pointerTarget.x = nx;
    this.pointerTarget.y = -ny;
  }

  private hitTestCard(): THREE.Intersection | null {
    if (!this.activeCardGroup) return null;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObject(this.activeCardGroup, true);
    return hits.length > 0 ? hits[0] : null;
  }

  private onDoubleClick = (e: MouseEvent) => {
    this.updatePointerNdc(e.clientX, e.clientY);
    if (this.lanyardPhysics) {
      const hit = this.hitTestCard();
      if (hit) {
        this.lanyardPhysics.flipCard180();
      }
    } else {
      const hit = this.hitTestCard();
      if (hit) {
        this.flipCardView();
      }
    }
  };

  private onPointerDown = (e: PointerEvent) => {
    this.updatePointerNdc(e.clientX, e.clientY);

    // 1. Shift + Left Drag = Direct Studio Light Rig Steering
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
      return;
    }

    // 2. Hang Physics Mode: Grabbing the card directly pulls & swings it on the lanyard!
    if (this.lanyardPhysics && e.button === 0) {
      const hit = this.hitTestCard();
      if (hit) {
        e.preventDefault();
        e.stopPropagation();
        this.cameraTween = null;
        this.controls.enabled = false;

        this.camera.getWorldDirection(this.camDirScratch);
        this.dragPlane.setFromNormalAndCoplanarPoint(
          this.camDirScratch.negate(),
          hit.point
        );
        this.lanyardPhysics.beginDrag(hit.point);
        this.renderer.domElement.style.cursor = 'grabbing';
        try {
          this.renderer.domElement.setPointerCapture(e.pointerId);
        } catch {
          // Ignore synthetic pointer events without active pointerId
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    this.updatePointerNdc(e.clientX, e.clientY);

    // Direct studio light drag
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
      return;
    }

    // Active physical card pull
    if (this.lanyardPhysics && this.lanyardPhysics.isCardDragged()) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.dragPlane, this.dragIntersect)) {
        this.lanyardPhysics.updateDrag(this.dragIntersect);
      }
      return;
    }

    // Subtle grab cursor cue when hovering over hanging card
    if (this.lanyardPhysics) {
      const hit = this.hitTestCard();
      this.renderer.domElement.style.cursor = hit ? 'grab' : 'move';
    } else {
      this.renderer.domElement.style.cursor = 'grab';
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.lightDragging) {
      this.lightDragging = false;
      this.controls.enabled = true;
      this.callbacks.onLightDrag?.(
        this.lighting.lightAngle,
        this.lighting.lightElevation,
        false
      );
    }

    if (this.lanyardPhysics && this.lanyardPhysics.isCardDragged()) {
      this.lanyardPhysics.endDrag();
      this.controls.enabled = true;
      this.renderer.domElement.style.cursor = 'grab';
      try {
        if (this.renderer.domElement.hasPointerCapture(e.pointerId)) {
          this.renderer.domElement.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture wasn't set
      }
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

  private syncAnimatedFrontSticker(presetId: PresetId, data: CardData): THREE.Texture | null {
    const isAnimatedPs2 =
      presetId === 'ps2' &&
      Boolean(data.ps2.frontStickerUrl) &&
      (data.ps2.frontStickerMediaType === 'video' ||
        data.ps2.frontStickerMediaType === 'gif');

    const nextKey = isAnimatedPs2
      ? `${data.ps2.frontStickerMediaType}::${data.ps2.frontStickerUrl}`
      : '';

    if (nextKey !== this.animatedStickerKey) {
      if (this.animatedFrontSticker) {
        this.animatedFrontSticker.dispose();
        this.animatedFrontSticker = null;
      }
      this.animatedStickerKey = nextKey;

      if (isAnimatedPs2 && data.ps2.frontStickerUrl) {
        this.animatedFrontSticker =
          data.ps2.frontStickerMediaType === 'video'
            ? AnimatedStickerController.createVideo(
                data.ps2.frontStickerUrl,
                data.ps2.frontStickerPlaying
              )
            : AnimatedStickerController.createGif(
                data.ps2.frontStickerUrl,
                data.ps2.frontStickerPlaying
              );
      }
    }

    if (this.animatedFrontSticker) {
      this.animatedFrontSticker.setPlaying(data.ps2.frontStickerPlaying);
      return this.animatedFrontSticker.texture;
    }
    return null;
  }

  /**
   * Captures the currently playing MP4/GIF frame so .GLB export embeds a crisp still frame!
   */
  public captureAnimatedFrontStickerStill(): HTMLCanvasElement | null {
    return this.animatedFrontSticker?.captureStillCanvas() ?? null;
  }

  public updateCard(
    presetId: PresetId,
    data: CardData,
    material: MaterialConfig,
    artwork: CustomArtworkImages,
    layoutMode: ShowcaseLayout,
    hangPhysics: boolean
  ): SceneStats {
    const useHang = hangPhysics && layoutMode === 'single';
    const presetChanged = this.activePresetId !== presetId;
    const layoutChanged = this.activeLayoutMode !== layoutMode;
    const hangChanged = this.activeHangMode !== useHang;

    this.activePresetId = presetId;
    this.activeLayoutMode = layoutMode;
    this.activeHangMode = useHang;

    const liveFrontStickerTex = this.syncAnimatedFrontSticker(presetId, data);

    // Cleanly tear down previous card & physics rig
    if (this.lanyardPhysics) {
      this.scene.remove(this.lanyardPhysics.group);
      this.lanyardPhysics.dispose();
      this.lanyardPhysics = null;
    }
    if (this.activeCardGroup) {
      this.activeCardGroup.parent?.remove(this.activeCardGroup);
      disposeCardGroup(this.activeCardGroup);
      this.activeCardGroup = null;
    }
    if (this.activeTextures) {
      this.activeTextures.dispose();
      this.activeTextures = null;
    }

    const textures = generateCardTextures(presetId, data, material, artwork, 1024);
    this.activeTextures = textures;

    let group: THREE.Group;

    if (useHang) {
      // Build card cleanly prepared for physical hanging lanyard (swivel clasp/slot only)
      group = buildCardGroup(
        presetId,
        material,
        textures,
        true,
        data.ps2,
        false,
        liveFrontStickerTex
      );
      const physCfg = getPhysicsLanyardConfig(presetId, material, textures);

      // Place ceiling anchor just above the top edge of viewport so strap rises smoothly off-screen,
      // and calibrate ropeLength so EVERY preset's card hangs dead-center around y = -0.2!
      const anchorY = 4.65;
      const desiredCardCenterY = -0.22;
      const calibratedRopeLen = Math.max(
        1.35,
        anchorY - (physCfg.attachY + desiredCardCenterY)
      );

      const physics = new LanyardPhysicsSystem(physCfg.ribbonMaterial, {
        anchorPos: new THREE.Vector3(0, anchorY, 0),
        ropeLength: calibratedRopeLen,
        segments: 9,
        ribbonWidth: physCfg.ribbonWidth,
        ribbonThickness: physCfg.ribbonThickness,
      });

      // Offset card inside physics pivot so it rotates around its EXACT physical clasp/slot!
      group.position.set(0, -physCfg.attachY, 0);
      physics.cardPivot.add(group);
      this.scene.add(physics.group);
      this.lanyardPhysics = physics;

      if (presetChanged || hangChanged) {
        physics.applyEntranceImpulse();
      }
    } else {
      group = buildShowcaseGroup(
        presetId,
        material,
        textures,
        layoutMode,
        data.ps2,
        false,
        liveFrontStickerTex
      );
      const hasTallLanyard =
        (presetId === 'beyond' || presetId === 'm22' || presetId === 'esco') &&
        material.showHardware;
      group.position.y = hasTallLanyard ? (presetId === 'esco' ? -0.52 : -0.35) : 0;
      this.cardPivot.add(group);
    }

    this.activeCardGroup = group;

    const isTall =
      presetId === 'ps2' ||
      presetId === 'beyond' ||
      presetId === 'm22' ||
      presetId === 'prism' ||
      presetId === 'esco';
    this.shadowPlane.position.y =
      layoutMode === 'dual'
        ? -2.75
        : useHang
          ? -2.95
          : isTall
            ? -2.65
            : -1.95;

    if (presetChanged || layoutChanged || hangChanged) {
      this.setCameraView('hero');
    }

    const measureTarget = this.lanyardPhysics ? this.lanyardPhysics.group : group;
    return computeGroupStats(measureTarget, presetId, material.thickness);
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
      this.activePresetId === 'ps2' ||
      this.activePresetId === 'beyond' ||
      this.activePresetId === 'm22' ||
      this.activePresetId === 'prism' ||
      this.activePresetId === 'esco';

    let dist = isTall ? 8.2 : 6.45;
    if (this.activePresetId === 'esco' && !this.activeHangMode) dist = 8.9;
    if (this.activeHangMode) dist = isTall ? 8.9 : 8.1;
    if (this.activeLayoutMode === 'dual') dist *= 1.32;

    const endTarget = new THREE.Vector3(0, this.activeHangMode ? 0.15 : 0, 0);
    const endPos = new THREE.Vector3();

    switch (view) {
      case 'front':
        endPos.set(0, this.activeHangMode ? 0.18 : 0.05, dist);
        break;
      case 'back':
        endPos.set(0, this.activeHangMode ? 0.18 : 0.05, -dist);
        break;
      case 'edge':
        endPos.set(dist * 0.78, 0.35, dist * 0.24);
        break;
      case 'top':
        endPos.set(0.2, dist * 0.92, dist * 0.32);
        break;
      case 'hero':
      default:
        endPos.set(
          this.activeHangMode ? dist * 0.16 : dist * 0.32,
          this.activeHangMode ? 0.2 : dist * 0.12,
          dist * (this.activeHangMode ? 0.98 : 0.94)
        );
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

  /**
   * Flips the card front <-> back!
   * In Hang Physics mode, physically spins the badge 180° around its swivel clasp right in front of you!
   * In static mode, smoothly orbits the camera 180° around the card.
   */
  public flipCardView() {
    if (this.lanyardPhysics) {
      this.lanyardPhysics.flipCard180();
      return;
    }
    if (this.camera.position.z >= 0) {
      this.setCameraView('back');
    } else {
      this.setCameraView('front');
    }
  }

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

    this.scene.background = prevBg;
    this.shadowPlane.visible = prevShadowVis;
    this.renderer.setClearAlpha(prevClearAlpha);
    this.composer.render();

    return dataUrl;
  }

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

      const targetObj = this.lanyardPhysics ? this.lanyardPhysics.group : this.cardPivot;
      const startYaw = targetObj.rotation.y;
      recorder.start();

      this.recordingState = {
        startTime: performance.now(),
        durationMs: durationSec * 1000,
        startYaw,
        onProgress: options.onProgress,
        finish: () => {
          targetObj.rotation.y = startYaw;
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

    // Smooth cursor parallax damping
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

    // Advance animated GIF sticker frame timing cleanly
    if (this.animatedFrontSticker) {
      this.animatedFrontSticker.update(delta);
    }

    // Subtle alive LED indicator lamp breathing glow on PS2 status lamps
    if (this.activeCardGroup && this.activePresetId === 'ps2') {
      const pulse = 0.86 + 0.14 * Math.sin(elapsed * 2.8);
      this.activeCardGroup.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.name === 'PS2StatusLedLens') {
          const mat = obj.material as THREE.MeshStandardMaterial;
          if (mat && 'emissiveIntensity' in mat) {
            mat.emissiveIntensity = 3.9 * pulse;
          }
        } else if (obj instanceof THREE.PointLight && obj.name === 'PS2StatusLedLight') {
          obj.intensity = 0.78 * pulse;
        }
      });
    }

    // Step Verlet hanging lanyard & swivel card physics!
    if (this.lanyardPhysics) {
      const windX = this.sceneConfig.handTilt ? this.pointerSmooth.x * 1.4 : 0;
      const windY = this.sceneConfig.handTilt ? this.pointerSmooth.y * 0.9 : 0;
      this.lanyardPhysics.step(delta, windX, windY);
    }

    // 360° Turntable Video Recording override
    if (this.recordingState) {
      const targetObj = this.lanyardPhysics ? this.lanyardPhysics.group : this.cardPivot;
      const elapsedRec = performance.now() - this.recordingState.startTime;
      const t = Math.min(1, elapsedRec / this.recordingState.durationMs);
      targetObj.rotation.y = this.recordingState.startYaw + t * Math.PI * 2;
      this.updateLightRigPositions(t * Math.PI * 2 * 0.5);
      this.recordingState.onProgress?.(Math.round(t * 100));
      if (t >= 1) {
        this.recordingState.finish();
      }
    } else {
      if (!this.lanyardPhysics) {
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
      } else if (this.sceneConfig.handTilt) {
        this.updateLightRigPositions(this.sweepPhase);
      }

      if (this.lighting.sweepAnimate && !this.lightDragging) {
        this.sweepPhase += delta * this.lighting.sweepSpeed * 1.6;
        this.updateLightRigPositions(this.sweepPhase);
      }
    }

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
    dom.removeEventListener('dblclick', this.onDoubleClick);
    window.removeEventListener('pointerup', this.onPointerUp);

    this.controls.dispose();

    if (this.lanyardPhysics) {
      this.lanyardPhysics.dispose();
    }
    if (this.animatedFrontSticker) {
      this.animatedFrontSticker.dispose();
    }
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
