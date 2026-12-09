export type PresetId =
  | 'ps2'
  | 'quantum'
  | 'ross'
  | 'beyond'
  | 'm22'
  | 'prism'
  | 'kairos'
  | 'a24'
  | 'esco';

export type LightingPresetId =
  | 'obsidian'
  | 'gallery'
  | 'editorial'
  | 'cobalt'
  | 'frost';

export type CardFinish =
  | 'machined-chrome'
  | 'brushed-metal'
  | 'satin-anodized'
  | 'raw-steel'
  | 'frosted-acrylic'
  | 'matte-obsidian';

export type CameraViewId = 'hero' | 'front' | 'back' | 'edge' | 'top';

export type ShowcaseLayout = 'single' | 'dual';

export interface Ps2Customization {
  // Editable front & back texts
  headerTitle: string;
  capacity: string;
  subtitle: string;
  bottomText: string;
  frontStickerCaption: string;
  backHeading: string;
  backCompany: string;
  backModel: string;
  backStickerCopy: string;
  backStickerDate: string;
  backStickerSerial: string;

  // Independent logo visibility toggles
  showTopLogo: boolean;
  showMiddleLogo: boolean;
  showBottomLogo: boolean;
  showBackLogos: boolean;

  // Optional SVG / PNG replacements for each logo slot
  topLogoUrl: string | null;
  middleLogoUrl: string | null;
  bottomLogoUrl: string | null;
  bottomLogoScale: number;
  backLogoUrl: string | null;

  // Replaceable 2:1 Stickers (Front supports PNG/JPG/SVG + Animated GIF + MP4/WebM!)
  frontStickerUrl: string | null;
  frontStickerMediaType: 'image' | 'gif' | 'video';
  frontStickerPlaying: boolean;
  backStickerUrl: string | null;
  stickerGlossy: boolean;

  // Live Availability Status Lamp (Green = Available, Red = Not Available)
  availabilityStatus: 'available' | 'unavailable';
  showFrontStatusLamp: boolean;
  showBackStatusLamp: boolean;
  availableLabel: string;
  unavailableLabel: string;
}

export interface CardData {
  brand: string;
  name: string;
  role: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  location: string;
  badgeNumber: string;
  description: string;
  customLogoUrl: string | null;
  logoScale: number;
  // Designer workflow: Full Figma / Illustrator card artwork upload
  customFrontArtworkUrl: string | null;
  customBackArtworkUrl: string | null;
  autoEmbossArtwork: boolean;
  invertArtworkEmboss: boolean;
  // PS2 Memory Card dedicated customization
  ps2: Ps2Customization;
}

export interface MaterialConfig {
  finish: CardFinish;
  baseColor: string;
  secondaryColor: string;
  accentColor: string;
  textColor: string;
  metalness: number;
  roughness: number;
  anisotropy: number;
  clearcoat: number;
  embossDepth: number;
  thickness: number;
  cornerRadius: number;
  showHardware: boolean;
  showBackCard: boolean;
  showRivets: boolean;
}

export interface LightingConfig {
  preset: LightingPresetId;
  keyIntensity: number;
  rimIntensity: number;
  envIntensity: number;
  lightAngle: number; // degrees 0-360
  lightElevation: number; // degrees 5-85
  keyColor: string;
  rimColor: string;
  sweepAnimate: boolean;
  sweepSpeed: number;
  bloomStrength: number;
  exposure: number;
  backgroundColor: string;
  bgGradient: boolean;
}

export interface SceneConfig {
  autoRotate: boolean;
  autoRotateSpeed: number;
  floatMotion: boolean;
  showShadow: boolean;
  handTilt: boolean;
  hangPhysics: boolean;
  layoutMode: ShowcaseLayout;
}

export interface PresetDefinition {
  id: PresetId;
  name: string;
  shortName: string;
  subtitle: string;
  tag: string;
  inspirationNote: string;
  aspect: 'horizontal' | 'vertical' | 'square';
  dimensions: { width: number; height: number }; // scene units (1 unit ≈ 25mm)
  swatchGradient: string;
  swatchAccent: string;
  recommendedLighting: LightingPresetId;
  defaultData: CardData;
  defaultMaterial: MaterialConfig;
}

export interface LightingPresetDefinition {
  id: LightingPresetId;
  name: string;
  description: string;
  swatch: string;
  config: Omit<LightingConfig, 'preset'>;
}

export interface SceneStats {
  triangles: number;
  meshes: number;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
}
