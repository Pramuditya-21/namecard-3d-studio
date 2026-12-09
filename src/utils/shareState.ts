import { CARD_PRESETS, LIGHTING_PRESETS } from '../data/presets';
import {
  CardData,
  LightingConfig,
  MaterialConfig,
  PresetId,
  ShowcaseLayout,
} from '../types/card';

export interface SharePayload {
  presetId: PresetId;
  data: Partial<CardData>;
  material: Partial<MaterialConfig>;
  lighting: Partial<LightingConfig>;
  layoutMode: ShowcaseLayout;
  handTilt: boolean;
  hangPhysics?: boolean;
  present: boolean;
}

function toBase64Url(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

/**
 * Builds a shareable presentation URL encoding preset, typography, material, lighting, and layout.
 * Strips large base64 image uploads so the link remains clean and fast to share.
 */
export function buildShareUrl(state: {
  presetId: PresetId;
  cardData: CardData;
  material: MaterialConfig;
  lighting: LightingConfig;
  layoutMode: ShowcaseLayout;
  handTilt: boolean;
  hangPhysics: boolean;
  present?: boolean;
}): string {
  const {
    customLogoUrl: _logo,
    customFrontArtworkUrl: _front,
    customBackArtworkUrl: _back,
    ps2,
    ...textData
  } = state.cardData;

  const cleanPs2 = {
    ...ps2,
    topLogoUrl: null,
    middleLogoUrl: null,
    bottomLogoUrl: null,
    backLogoUrl: null,
    frontStickerUrl: null,
    frontStickerMediaType: 'image' as const,
    backStickerUrl: null,
  };

  const payload: SharePayload = {
    presetId: state.presetId,
    data: { ...textData, ps2: cleanPs2 },
    material: state.material,
    lighting: state.lighting,
    layoutMode: state.layoutMode,
    handTilt: state.handTilt,
    hangPhysics: state.hangPhysics,
    present: state.present ?? true,
  };

  const encoded = toBase64Url(JSON.stringify(payload));
  const url = new URL(window.location.href);
  url.hash = `s=${encoded}`;
  return url.toString();
}

/**
 * Restores shared presentation state from the URL hash (`#s=...`) if present and valid.
 */
export function parseShareUrl(): {
  presetId: PresetId;
  cardData: CardData;
  material: MaterialConfig;
  lighting: LightingConfig;
  layoutMode: ShowcaseLayout;
  handTilt: boolean;
  hangPhysics: boolean;
  present: boolean;
} | null {
  try {
    const hash = window.location.hash;
    if (!hash || !hash.startsWith('#s=')) return null;

    const raw = fromBase64Url(hash.slice(3));
    const parsed = JSON.parse(raw) as Partial<SharePayload>;
    if (!parsed.presetId || !(parsed.presetId in CARD_PRESETS)) return null;

    const preset = CARD_PRESETS[parsed.presetId];
    const lightPresetId =
      parsed.lighting?.preset && parsed.lighting.preset in LIGHTING_PRESETS
        ? parsed.lighting.preset
        : preset.recommendedLighting;

    return {
      presetId: parsed.presetId,
      cardData: {
        ...preset.defaultData,
        ...(parsed.data ?? {}),
        customLogoUrl: null,
        customFrontArtworkUrl: null,
        customBackArtworkUrl: null,
        ps2: {
          ...preset.defaultData.ps2,
          ...(parsed.data?.ps2 ?? {}),
          topLogoUrl: null,
          middleLogoUrl: null,
          bottomLogoUrl: null,
          backLogoUrl: null,
          frontStickerUrl: null,
          frontStickerMediaType: 'image',
          backStickerUrl: null,
        },
      },
      material: {
        ...preset.defaultMaterial,
        ...(parsed.material ?? {}),
      },
      lighting: {
        preset: lightPresetId,
        ...LIGHTING_PRESETS[lightPresetId].config,
        ...(parsed.lighting ?? {}),
      },
      layoutMode: parsed.layoutMode === 'dual' ? 'dual' : 'single',
      handTilt: Boolean(parsed.handTilt),
      hangPhysics: Boolean(parsed.hangPhysics),
      present: Boolean(parsed.present),
    };
  } catch {
    return null;
  }
}
