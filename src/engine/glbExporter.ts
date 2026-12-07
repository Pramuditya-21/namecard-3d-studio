import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import {
  CardData,
  MaterialConfig,
  PresetId,
  ShowcaseLayout,
} from '../types/card';
import {
  buildShowcaseGroup,
  computeGroupStats,
  disposeCardGroup,
} from './cardGeometry';
import {
  CustomArtworkImages,
  generateCardTextures,
  GeneratedCardTextures,
} from './proceduralTextures';

export interface GlbExportOptions {
  presetId: PresetId;
  data: CardData;
  material: MaterialConfig;
  artwork: CustomArtworkImages;
  layoutMode: ShowcaseLayout;
  filename: string;
  resolution: 1024 | 2048;
  includeHardware: boolean;
  realWorldMeters: boolean;
  optimizeForWeb: boolean;
}

export interface GlbExportResult {
  blob: Blob;
  filename: string;
  byteLength: number;
  triangles: number;
  meshes: number;
}

function downscaleCanvas(
  source: HTMLCanvasElement,
  maxDim: number
): HTMLCanvasElement {
  const maxSide = Math.max(source.width, source.height);
  if (maxSide <= maxDim) return source;
  const ratio = maxDim / maxSide;
  const out = document.createElement('canvas');
  out.width = Math.round(source.width * ratio);
  out.height = Math.round(source.height * ratio);
  const ctx = out.getContext('2d')!;
  ctx.drawImage(source, 0, 0, out.width, out.height);
  return out;
}

/**
 * Compresses an opaque CanvasTexture into a glTF-2.0-native JPEG HTMLImageElement
 * so GLTFExporter embeds compact JPEG buffers instead of massive raw PNGs (~65-75% smaller!).
 */
async function compressTextureToJpeg(
  tex: THREE.CanvasTexture | undefined,
  quality: number,
  maxDim?: number
) {
  if (!tex || !(tex.image instanceof HTMLCanvasElement)) return;
  const canvas = maxDim ? downscaleCanvas(tex.image, maxDim) : tex.image;
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const img = new Image();
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('Failed to encode compressed texture'));
    img.src = dataUrl;
  });
  tex.image = img;
  tex.needsUpdate = true;
}

/**
 * Resizes normal/roughness canvas down cleanly for compact web GLB without losing crispness.
 */
function resizeTextureCanvas(
  tex: THREE.CanvasTexture | undefined,
  maxDim: number
) {
  if (!tex || !(tex.image instanceof HTMLCanvasElement)) return;
  tex.image = downscaleCanvas(tex.image, maxDim);
  tex.needsUpdate = true;
}

async function optimizeTexturesForCompactGlb(
  textures: GeneratedCardTextures,
  resolution: number
) {
  const normalMax = Math.min(1024, resolution);
  const roughMax = Math.min(768, resolution);

  // Compress opaque albedo maps to high-quality JPEG (core glTF 2.0 spec — universal support!)
  // Keep transparent Prism overlays as crisp PNG so alpha is preserved 100%
  const tasks: Promise<void>[] = [];
  if (!textures.hasFrontAlpha) {
    tasks.push(compressTextureToJpeg(textures.frontMap, 0.9));
  }
  if (!textures.hasBackAlpha) {
    tasks.push(compressTextureToJpeg(textures.backMap, 0.9));
  }
  tasks.push(compressTextureToJpeg(textures.coinMap, 0.9));
  tasks.push(compressTextureToJpeg(textures.opalMap, 0.9));
  tasks.push(compressTextureToJpeg(textures.lanyardMap, 0.88));

  // Compress roughness & metalness maps
  tasks.push(compressTextureToJpeg(textures.frontRoughnessMap, 0.84, roughMax));
  tasks.push(compressTextureToJpeg(textures.backRoughnessMap, 0.84, roughMax));
  tasks.push(compressTextureToJpeg(textures.frontMetalnessMap, 0.84, roughMax));
  tasks.push(compressTextureToJpeg(textures.backMetalnessMap, 0.84, roughMax));

  // Keep tangent-space normal maps crisp (high-quality JPEG @ 0.92 at <= 1024px gives sharp relief & tiny size)
  resizeTextureCanvas(textures.frontNormalMap, normalMax);
  resizeTextureCanvas(textures.backNormalMap, normalMax);
  tasks.push(compressTextureToJpeg(textures.frontNormalMap, 0.92, normalMax));
  tasks.push(compressTextureToJpeg(textures.backNormalMap, 0.92, normalMax));
  tasks.push(compressTextureToJpeg(textures.coinNormalMap, 0.92, Math.min(768, normalMax)));
  tasks.push(compressTextureToJpeg(textures.opalNormalMap, 0.92, 512));
  tasks.push(compressTextureToJpeg(textures.lanyardNormalMap, 0.9, 256));

  await Promise.all(tasks);
}

/**
 * Exports the active 3D namecard (single or dual showcase + geometry + baked PBR maps)
 * into a self-contained binary glTF 2.0 (.glb) file.
 */
export async function exportCardToGlb(
  options: GlbExportOptions
): Promise<GlbExportResult> {
  const {
    presetId,
    data,
    material,
    artwork,
    layoutMode,
    filename,
    resolution,
    includeHardware,
    realWorldMeters,
    optimizeForWeb,
  } = options;

  const exportMaterial: MaterialConfig = {
    ...material,
    showHardware: includeHardware ? material.showHardware : false,
    showBackCard: includeHardware ? material.showBackCard : false,
  };

  const textures = generateCardTextures(
    presetId,
    data,
    exportMaterial,
    artwork,
    resolution
  );

  if (optimizeForWeb) {
    await optimizeTexturesForCompactGlb(textures, resolution);
  }

  const cardGroup = buildShowcaseGroup(
    presetId,
    exportMaterial,
    textures,
    layoutMode,
    data.ps2,
    true
  );
  const stats = computeGroupStats(cardGroup, presetId, exportMaterial.thickness);

  const exportRoot = new THREE.Group();
  exportRoot.name = 'AtelierNamecardRoot';
  if (realWorldMeters) {
    cardGroup.scale.setScalar(0.025);
  }
  exportRoot.add(cardGroup);
  exportRoot.updateMatrixWorld(true);

  const exporter = new GLTFExporter();

  try {
    const arrayBuffer = (await exporter.parseAsync(exportRoot, {
      binary: true,
      onlyVisible: true,
      maxTextureSize: resolution,
    })) as ArrayBuffer;

    const cleanName = (filename.trim() || `namecard-${presetId}`).replace(
      /\.glb$/i,
      ''
    );
    const finalName = `${cleanName}.glb`;
    const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });

    return {
      blob,
      filename: finalName,
      byteLength: arrayBuffer.byteLength,
      triangles: stats.triangles,
      meshes: stats.meshes,
    };
  } finally {
    disposeCardGroup(cardGroup);
    textures.dispose();
  }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
}
