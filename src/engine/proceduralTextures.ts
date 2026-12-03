import * as THREE from 'three';
import { CardData, CardFinish, MaterialConfig, PresetId } from '../types/card';

export interface CustomArtworkImages {
  logo: HTMLImageElement | null;
  front: HTMLImageElement | null;
  back: HTMLImageElement | null;
}

export interface GeneratedCardTextures {
  frontMap: THREE.CanvasTexture;
  frontNormalMap: THREE.CanvasTexture;
  frontRoughnessMap: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  backNormalMap: THREE.CanvasTexture;
  backRoughnessMap: THREE.CanvasTexture;
  coinMap?: THREE.CanvasTexture;
  coinNormalMap?: THREE.CanvasTexture;
  opalMap?: THREE.CanvasTexture;
  opalNormalMap?: THREE.CanvasTexture;
  lanyardMap?: THREE.CanvasTexture;
  lanyardNormalMap?: THREE.CanvasTexture;
  hasFrontAlpha?: boolean;
  hasBackAlpha?: boolean;
  dispose: () => void;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return [canvas, ctx];
}

/**
 * Converts a grayscale heightmap canvas (128 = flat, <128 = debossed, >128 = embossed)
 * into a tangent-space RGB normal map canvas using a Sobel kernel.
 */
function heightToNormalCanvas(
  heightCanvas: HTMLCanvasElement,
  strength: number
): HTMLCanvasElement {
  const w = heightCanvas.width;
  const h = heightCanvas.height;
  const srcCtx = heightCanvas.getContext('2d', { willReadFrequently: true })!;
  const src = srcCtx.getImageData(0, 0, w, h).data;

  const [outCanvas, outCtx] = createCanvas(w, h);
  const outImg = outCtx.createImageData(w, h);
  const dst = outImg.data;

  const getH = (x: number, y: number): number => {
    const cx = x < 0 ? 0 : x >= w ? w - 1 : x;
    const cy = y < 0 ? 0 : y >= h ? h - 1 : y;
    return src[(cy * w + cx) * 4] / 255;
  };

  const s = Math.max(0.05, strength);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const tl = getH(x - 1, y - 1);
      const t = getH(x, y - 1);
      const tr = getH(x + 1, y - 1);
      const l = getH(x - 1, y);
      const r = getH(x + 1, y);
      const bl = getH(x - 1, y + 1);
      const b = getH(x, y + 1);
      const br = getH(x + 1, y + 1);

      const dX = tr + 2 * r + br - (tl + 2 * l + bl);
      const dY = bl + 2 * b + br - (tl + 2 * t + tr);

      let nx = -dX * s;
      let ny = dY * s;
      let nz = 1.0;

      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * w + x) * 4;
      dst[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

/**
 * Silky luxury surface base generator designed to pair with Three.js optical Anisotropy.
 * Keeps normal-map grain whisper-subtle so brushed aluminum reflects smooth studio bands
 * without corduroy/scanline noise, while debossed & embossed typography stays razor-sharp.
 */
function paintBrushedMetalBase(
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  baseHex: string,
  baseRoughness: number,
  finish: CardFinish,
  seed = 42
) {
  const rand = mulberry32(seed);

  albedoCtx.fillStyle = baseHex;
  albedoCtx.fillRect(0, 0, w, h);

  heightCtx.fillStyle = 'rgb(128,128,128)';
  heightCtx.fillRect(0, 0, w, h);

  const rVal = Math.round(Math.min(1, Math.max(0.05, baseRoughness)) * 255);
  roughCtx.fillStyle = `rgb(${rVal},${rVal},${rVal})`;
  roughCtx.fillRect(0, 0, w, h);

  if (finish === 'brushed-metal') {
    // Whisper-fine optical hairline brushing (pairs cleanly with MeshPhysicalMaterial.anisotropy!)
    for (let i = 0; i < 2400; i++) {
      const y = rand() * h;
      const x = rand() * w;
      const len = (0.25 + rand() * 0.75) * w;
      const bright = rand() > 0.5;
      const alpha = 0.005 + rand() * 0.012;

      albedoCtx.strokeStyle = bright
        ? `rgba(255,255,255,${alpha})`
        : `rgba(0,0,0,${alpha * 0.75})`;
      albedoCtx.lineWidth = 0.5 + rand() * 0.7;
      albedoCtx.beginPath();
      albedoCtx.moveTo(x - len * 0.5, y);
      albedoCtx.lineTo(x + len * 0.5, y + (rand() - 0.5) * 0.4);
      albedoCtx.stroke();

      // Ultra-delicate height modulation (leaves smooth specular sheen intact!)
      heightCtx.strokeStyle = bright
        ? `rgba(130,130,130,${alpha * 1.1})`
        : `rgba(126,126,126,${alpha * 1.1})`;
      heightCtx.lineWidth = 0.7;
      heightCtx.beginPath();
      heightCtx.moveTo(x - len * 0.5, y);
      heightCtx.lineTo(x + len * 0.5, y);
      heightCtx.stroke();

      const rDelta = bright ? Math.max(16, rVal - 14) : Math.min(238, rVal + 14);
      roughCtx.strokeStyle = `rgba(${rDelta},${rDelta},${rDelta},${alpha * 2.5})`;
      roughCtx.lineWidth = 0.9;
      roughCtx.beginPath();
      roughCtx.moveTo(x - len * 0.5, y);
      roughCtx.lineTo(x + len * 0.5, y);
      roughCtx.stroke();
    }
  } else if (finish === 'raw-steel') {
    // Silky raw steel base + organic wear scratches & patina (NO.7 / Kairos)
    for (let i = 0; i < 1600; i++) {
      const y = rand() * h;
      const bright = rand() > 0.48;
      const alpha = 0.006 + rand() * 0.014;
      albedoCtx.strokeStyle = bright
        ? `rgba(255,255,255,${alpha})`
        : `rgba(20,22,26,${alpha * 0.85})`;
      albedoCtx.lineWidth = 0.5 + rand() * 0.85;
      albedoCtx.beginPath();
      albedoCtx.moveTo(0, y);
      albedoCtx.lineTo(w, y + (rand() - 0.5) * 1.2);
      albedoCtx.stroke();

      heightCtx.strokeStyle = bright
        ? `rgba(130,130,130,${alpha * 1.1})`
        : `rgba(126,126,126,${alpha * 1.1})`;
      heightCtx.lineWidth = 0.7;
      heightCtx.beginPath();
      heightCtx.moveTo(0, y);
      heightCtx.lineTo(w, y);
      heightCtx.stroke();
    }
    // Delicate authentic industrial micro-scratches
    for (let i = 0; i < 130; i++) {
      const x1 = rand() * w;
      const y1 = rand() * h;
      const angle = rand() * Math.PI * 2;
      const len = 14 + rand() * 105;
      const x2 = x1 + Math.cos(angle) * len;
      const y2 = y1 + Math.sin(angle) * len;
      const isDeep = rand() > 0.8;

      albedoCtx.strokeStyle = isDeep
        ? `rgba(255,255,255,${0.05 + rand() * 0.05})`
        : `rgba(15,15,18,${0.03 + rand() * 0.04})`;
      albedoCtx.lineWidth = isDeep ? 0.85 : 0.5;
      albedoCtx.beginPath();
      albedoCtx.moveTo(x1, y1);
      albedoCtx.lineTo(x2, y2);
      albedoCtx.stroke();

      heightCtx.strokeStyle = isDeep
        ? `rgba(116,116,116,${0.18 + rand() * 0.14})`
        : `rgba(122,122,122,${0.1 + rand() * 0.1})`;
      heightCtx.lineWidth = isDeep ? 0.9 : 0.6;
      heightCtx.beginPath();
      heightCtx.moveTo(x1, y1);
      heightCtx.lineTo(x2, y2);
      heightCtx.stroke();

      const scratchRough = isDeep ? Math.min(235, rVal + 32) : Math.max(24, rVal - 20);
      roughCtx.strokeStyle = `rgba(${scratchRough},${scratchRough},${scratchRough},0.28)`;
      roughCtx.lineWidth = 1.1;
      roughCtx.beginPath();
      roughCtx.moveTo(x1, y1);
      roughCtx.lineTo(x2, y2);
      roughCtx.stroke();
    }
    // Subtle patina smudge variation
    for (let i = 0; i < 24; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const rad = 60 + rand() * 170;
      const grad = albedoCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      grad.addColorStop(0, `rgba(10,12,15,${0.022 + rand() * 0.035})`);
      grad.addColorStop(1, 'rgba(10,12,15,0)');
      albedoCtx.fillStyle = grad;
      albedoCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

      const rGrad = roughCtx.createRadialGradient(cx, cy, 4, cx, cy, rad);
      const cloudyR = Math.min(238, rVal + 38);
      rGrad.addColorStop(0, `rgba(${cloudyR},${cloudyR},${cloudyR},0.28)`);
      rGrad.addColorStop(1, `rgba(${cloudyR},${cloudyR},${cloudyR},0)`);
      roughCtx.fillStyle = rGrad;
      roughCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }
  } else if (finish === 'satin-anodized' || finish === 'matte-obsidian') {
    for (let i = 0; i < 3600; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const bright = rand() > 0.5;
      albedoCtx.fillStyle = bright ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.016)';
      albedoCtx.fillRect(x, y, 2, 2);

      heightCtx.fillStyle = bright ? 'rgba(130,130,130,0.18)' : 'rgba(126,126,126,0.18)';
      heightCtx.fillRect(x, y, 2, 2);
    }
    const sheen = albedoCtx.createLinearGradient(0, 0, w, h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.025)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    sheen.addColorStop(1, 'rgba(0,0,0,0.04)');
    albedoCtx.fillStyle = sheen;
    albedoCtx.fillRect(0, 0, w, h);
  } else if (finish === 'frosted-acrylic') {
    for (let i = 0; i < 4200; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const bright = rand() > 0.5;
      albedoCtx.fillStyle = bright ? 'rgba(255,255,255,0.018)' : 'rgba(130,145,165,0.014)';
      albedoCtx.fillRect(x, y, 2.5, 2.5);

      heightCtx.fillStyle = bright ? 'rgba(130,130,130,0.15)' : 'rgba(126,126,126,0.15)';
      heightCtx.fillRect(x, y, 2.5, 2.5);
    }
  }
}

function paintCottonPaperBase(
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  paperHex: string,
  seed = 108
) {
  const rand = mulberry32(seed);
  albedoCtx.fillStyle = paperHex;
  albedoCtx.fillRect(0, 0, w, h);

  heightCtx.fillStyle = 'rgb(128,128,128)';
  heightCtx.fillRect(0, 0, w, h);

  roughCtx.fillStyle = 'rgb(228,228,228)';
  roughCtx.fillRect(0, 0, w, h);

  for (let i = 0; i < 5200; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 1 + rand() * 3.2;
    const light = rand() > 0.5;
    albedoCtx.fillStyle = light ? 'rgba(255,255,255,0.07)' : 'rgba(155,146,132,0.05)';
    albedoCtx.fillRect(x, y, r, r * 0.75);

    heightCtx.fillStyle = light ? 'rgba(144,144,144,0.3)' : 'rgba(112,112,112,0.3)';
    heightCtx.fillRect(x, y, r, r * 0.8);
  }
  for (let i = 0; i < 380; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const ang = rand() * Math.PI * 2;
    const len = 4 + rand() * 14;
    albedoCtx.strokeStyle = 'rgba(120,112,102,0.055)';
    albedoCtx.lineWidth = 0.8;
    albedoCtx.beginPath();
    albedoCtx.moveTo(x, y);
    albedoCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    albedoCtx.stroke();

    heightCtx.strokeStyle = 'rgba(142,142,142,0.24)';
    heightCtx.lineWidth = 0.85;
    heightCtx.beginPath();
    heightCtx.moveTo(x, y);
    heightCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    heightCtx.stroke();
  }
}

function drawBeveledHeightText(
  heightCtx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    font: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    direction: 'deboss' | 'emboss';
    depth?: number;
    bevelBlur?: number;
  }
) {
  const {
    font,
    align = 'center',
    baseline = 'middle',
    direction,
    depth = 0.85,
    bevelBlur = 3.5,
  } = options;

  const targetGray =
    direction === 'deboss'
      ? Math.round(128 - 110 * depth)
      : Math.round(128 + 115 * depth);
  const midGray =
    direction === 'deboss'
      ? Math.round(128 - 55 * depth)
      : Math.round(128 + 58 * depth);

  heightCtx.save();
  heightCtx.font = font;
  heightCtx.textAlign = align;
  heightCtx.textBaseline = baseline;

  heightCtx.filter = `blur(${bevelBlur}px)`;
  heightCtx.fillStyle = `rgb(${midGray},${midGray},${midGray})`;
  heightCtx.fillText(text, x, y);

  heightCtx.filter = `blur(${Math.max(1, bevelBlur * 0.4)}px)`;
  heightCtx.fillStyle = `rgb(${targetGray},${targetGray},${targetGray})`;
  heightCtx.fillText(text, x, y);

  heightCtx.filter = 'none';
  heightCtx.fillStyle = `rgb(${targetGray},${targetGray},${targetGray})`;
  heightCtx.fillText(text, x, y);
  heightCtx.restore();
}

function drawBeveledLine(
  heightCtx: CanvasRenderingContext2D,
  albedoCtx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  lineWidth: number,
  direction: 'emboss' | 'deboss'
) {
  const val = direction === 'emboss' ? 228 : 42;
  heightCtx.save();
  heightCtx.strokeStyle = `rgb(${val},${val},${val})`;
  heightCtx.lineWidth = lineWidth;
  heightCtx.lineCap = 'round';
  heightCtx.filter = 'blur(2.5px)';
  heightCtx.beginPath();
  heightCtx.moveTo(x1, y1);
  heightCtx.lineTo(x2, y2);
  heightCtx.stroke();
  heightCtx.filter = 'none';
  heightCtx.lineWidth = Math.max(1, lineWidth * 0.65);
  heightCtx.beginPath();
  heightCtx.moveTo(x1, y1);
  heightCtx.lineTo(x2, y2);
  heightCtx.stroke();
  heightCtx.restore();

  albedoCtx.save();
  albedoCtx.strokeStyle = direction === 'emboss' ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
  albedoCtx.lineWidth = Math.max(1, lineWidth * 0.7);
  albedoCtx.lineCap = 'round';
  albedoCtx.beginPath();
  albedoCtx.moveTo(x1, y1);
  albedoCtx.lineTo(x2, y2);
  albedoCtx.stroke();
  albedoCtx.restore();
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 12
) {
  const words = text.split(/\s+/);
  let line = '';
  let currentY = y;
  let count = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      line = words[i];
      currentY += lineHeight;
      count++;
      if (count >= maxLines) return;
    } else {
      line = testLine;
    }
  }
  if (line && count < maxLines) {
    ctx.fillText(line, x, currentY);
  }
}

function drawCustomLogoIntoMaps(
  img: HTMLImageElement,
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  mode: 'emboss-metal' | 'print-light' | 'print-dark'
) {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const dw = img.width * ratio;
  const dh = img.height * ratio;
  const dx = cx - dw / 2;
  const dy = cy - dh / 2;

  if (mode === 'emboss-metal') {
    const [tmp, tCtx] = createCanvas(Math.ceil(dw + 16), Math.ceil(dh + 16));
    tCtx.drawImage(img, 8, 8, dw, dh);
    tCtx.globalCompositeOperation = 'source-in';
    tCtx.fillStyle = 'rgb(34,34,34)';
    tCtx.fillRect(0, 0, tmp.width, tmp.height);

    heightCtx.save();
    heightCtx.filter = 'blur(2.5px)';
    heightCtx.drawImage(tmp, dx - 8, dy - 8);
    heightCtx.filter = 'none';
    heightCtx.drawImage(tmp, dx - 8, dy - 8);
    heightCtx.restore();

    albedoCtx.save();
    albedoCtx.globalAlpha = 0.22;
    albedoCtx.drawImage(tmp, dx - 8, dy - 8);
    albedoCtx.restore();

    roughCtx.save();
    roughCtx.globalAlpha = 0.35;
    roughCtx.drawImage(tmp, dx - 8, dy - 8);
    roughCtx.restore();
  } else {
    albedoCtx.save();
    albedoCtx.drawImage(img, dx, dy, dw, dh);
    albedoCtx.restore();
  }
}

/**
 * Composites a full designer-uploaded PNG/SVG card face onto the physical material
 * AND optionally auto-generates a 3D foil/emboss heightmap + glossy spot-UV roughness mask!
 */
function compositeFullCustomArtwork(
  img: HTMLImageElement,
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  autoEmboss: boolean,
  invertEmboss: boolean
) {
  // Cover-fit artwork cleanly edge to edge
  const scale = Math.max(w / img.width, h / img.height);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const dx = (w - dw) / 2;
  const dy = (h - dh) / 2;

  // Draw onto scratch canvas first to analyze alpha & luminance for foil/emboss extraction
  const [artCanvas, artCtx] = createCanvas(w, h);
  artCtx.drawImage(img, dx, dy, dw, dh);

  // Composite onto albedo (transparent areas preserve underlying brushed metal / frosted glass!)
  albedoCtx.drawImage(artCanvas, 0, 0);

  if (!autoEmboss) return;

  const imgData = artCtx.getImageData(0, 0, w, h);
  const src = imgData.data;

  // Compute average luminance across visible pixels to auto-detect background vs foreground graphics
  let lumSum = 0;
  let visibleCount = 0;
  let transparentCount = 0;
  for (let i = 0; i < src.length; i += 16) {
    const a = src[i + 3];
    if (a < 20) {
      transparentCount++;
    } else {
      lumSum += 0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2];
      visibleCount++;
    }
  }
  const hasTransparency = transparentCount > visibleCount * 0.15;
  const avgLum = visibleCount > 0 ? lumSum / visibleCount : 128;

  const [maskCanvas, maskCtx] = createCanvas(w, h);
  const maskImg = maskCtx.createImageData(w, h);
  const dst = maskImg.data;

  const [uvCanvas, uvCtx] = createCanvas(w, h);
  const uvImg = uvCtx.createImageData(w, h);
  const uvDst = uvImg.data;

  for (let i = 0; i < src.length; i += 4) {
    const r = src[i];
    const g = src[i + 1];
    const b = src[i + 2];
    const a = src[i + 3] / 255;

    let feature = 0;
    if (hasTransparency) {
      // Transparent PNG artwork: opaque graphics become embossed/foiled!
      feature = a;
    } else {
      // Opaque Figma export: contrast relative to dominant background luminance
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const diff = Math.abs(lum - avgLum) / 145;
      feature = Math.min(1, Math.max(0, (diff - 0.12) * 1.45));
    }

    const dir = invertEmboss ? -1 : 1;
    const hVal = Math.round(Math.max(18, Math.min(242, 128 + dir * feature * 98)));
    dst[i] = hVal;
    dst[i + 1] = hVal;
    dst[i + 2] = hVal;
    dst[i + 3] = Math.round(feature * 255);

    // Glossy Spot-UV / metallic foil sheen on foreground elements
    uvDst[i] = 42;
    uvDst[i + 1] = 42;
    uvDst[i + 2] = 42;
    uvDst[i + 3] = Math.round(feature * 190);
  }

  maskCtx.putImageData(maskImg, 0, 0);
  uvCtx.putImageData(uvImg, 0, 0);

  // Soft bevel shoulder + sharp center pass into heightmap
  heightCtx.save();
  heightCtx.filter = 'blur(2.5px)';
  heightCtx.drawImage(maskCanvas, 0, 0);
  heightCtx.filter = 'none';
  heightCtx.drawImage(maskCanvas, 0, 0);
  heightCtx.restore();

  roughCtx.drawImage(uvCanvas, 0, 0);
}

function drawBarcode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  horizontal = true
) {
  const rand = mulberry32(907);
  ctx.save();
  ctx.fillStyle = color;
  if (horizontal) {
    let curY = y;
    while (curY < y + h) {
      const barH = 1.5 + Math.floor(rand() * 4.5);
      const gap = 1.5 + Math.floor(rand() * 3.5);
      if (curY + barH <= y + h) {
        ctx.fillRect(x, curY, w, barH);
      }
      curY += barH + gap;
    }
  } else {
    let curX = x;
    while (curX < x + w) {
      const barW = 2 + Math.floor(rand() * 5);
      const gap = 2 + Math.floor(rand() * 4);
      if (curX + barW <= x + w) {
        ctx.fillRect(curX, y, barW, h);
      }
      curX += barW + gap;
    }
  }
  ctx.restore();
}

function makeTexture(canvas: HTMLCanvasElement, isColor: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates the embossed metallic medallion coin textures for Prism (Inspo #4).
 */
function buildPrismCoinTextures(
  material: MaterialConfig,
  customLogo: HTMLImageElement | null,
  logoScale: number,
  size: number
): { coinMap: THREE.CanvasTexture; coinNormalMap: THREE.CanvasTexture } {
  const [aCanvas, aCtx] = createCanvas(size, size);
  const [hCanvas, hCtx] = createCanvas(size, size);
  const [, rCtx] = createCanvas(size, size);

  paintBrushedMetalBase(
    aCtx,
    hCtx,
    rCtx,
    size,
    size,
    material.accentColor,
    0.26,
    'satin-anodized',
    777
  );

  const cx = size / 2;
  const cy = size / 2;

  const rand = mulberry32(411);
  for (let r = 20; r < size * 0.49; r += 2.2) {
    const bright = rand() > 0.5;
    aCtx.strokeStyle = bright ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.03)';
    aCtx.lineWidth = 1;
    aCtx.beginPath();
    aCtx.arc(cx, cy, r, 0, Math.PI * 2);
    aCtx.stroke();
  }

  hCtx.save();
  hCtx.strokeStyle = 'rgb(218,218,218)';
  hCtx.lineWidth = size * 0.022;
  hCtx.filter = 'blur(3px)';
  hCtx.beginPath();
  hCtx.arc(cx, cy, size * 0.455, 0, Math.PI * 2);
  hCtx.stroke();

  hCtx.strokeStyle = 'rgb(52,52,52)';
  hCtx.lineWidth = size * 0.012;
  hCtx.filter = 'blur(2px)';
  hCtx.beginPath();
  hCtx.arc(cx, cy, size * 0.432, 0, Math.PI * 2);
  hCtx.stroke();
  hCtx.restore();

  if (customLogo) {
    const maxDim = size * 0.52 * logoScale;
    drawCustomLogoIntoMaps(
      customLogo,
      aCtx,
      hCtx,
      rCtx,
      cx,
      cy,
      maxDim,
      maxDim,
      'emboss-metal'
    );
  } else {
    const drawKnot = (
      ctx: CanvasRenderingContext2D,
      stroke: string,
      lineW: number,
      blurPx = 0
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineW;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (blurPx > 0) ctx.filter = `blur(${blurPx}px)`;

      const R = size * 0.145;
      const orbit = size * 0.112;
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3;
        ctx.save();
        ctx.rotate(ang);
        ctx.beginPath();
        ctx.arc(0, -orbit, R, -Math.PI * 0.82, Math.PI * 0.34);
        ctx.lineTo(R * 0.56, orbit * 0.46);
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI) / 3 - Math.PI / 6;
        const px = Math.cos(ang) * (size * 0.075);
        const py = Math.sin(ang) * (size * 0.075);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    };

    drawKnot(hCtx, 'rgb(42,42,42)', size * 0.024, 3);
    drawKnot(hCtx, 'rgb(28,28,28)', size * 0.015, 0);
    drawKnot(hCtx, 'rgb(185,185,185)', size * 0.006, 0);
    drawKnot(aCtx, 'rgba(0,0,0,0.16)', size * 0.018, 1);
  }

  const normalCanvas = heightToNormalCanvas(hCanvas, material.embossDepth * 1.4);
  return {
    coinMap: makeTexture(aCanvas, true),
    coinNormalMap: makeTexture(normalCanvas, false),
  };
}

/**
 * Generates the iridescent Ethiopian Fire Opal stone texture for A24 Opal Tin inlay (Inspo #6).
 */
function buildOpalGemTextures(
  accentHex: string,
  customLogo: HTMLImageElement | null,
  size: number
): { opalMap: THREE.CanvasTexture; opalNormalMap: THREE.CanvasTexture } {
  const [aCanvas, aCtx] = createCanvas(size, size);
  const [hCanvas, hCtx] = createCanvas(size, size);
  const rand = mulberry32(624);

  hCtx.fillStyle = 'rgb(128,128,128)';
  hCtx.fillRect(0, 0, size, size);

  if (customLogo) {
    aCtx.fillStyle = '#18181b';
    aCtx.fillRect(0, 0, size, size);
    const ratio = Math.max(size / customLogo.width, size / customLogo.height);
    const dw = customLogo.width * ratio;
    const dh = customLogo.height * ratio;
    aCtx.drawImage(customLogo, (size - dw) / 2, (size - dh) / 2, dw, dh);
  } else {
    // Rich rocky ochre / dark matrix rock base like Uncut Gems raw opal (Inspo #6!)
    const baseGrad = aCtx.createLinearGradient(0, 0, size, size);
    baseGrad.addColorStop(0, '#7c5334');
    baseGrad.addColorStop(0.32, '#cfd8df');
    baseGrad.addColorStop(0.58, '#8c4c28');
    baseGrad.addColorStop(0.84, '#47281a');
    baseGrad.addColorStop(1, '#1f2937');
    aCtx.fillStyle = baseGrad;
    aCtx.fillRect(0, 0, size, size);

    // Organic mineral strata clouds & white milky quartz veins
    const mineralColors = [
      'rgba(225,235,244,0.58)',
      'rgba(154,94,52,0.55)',
      'rgba(92,48,25,0.52)',
      'rgba(182,196,208,0.48)',
      'rgba(32,26,24,0.45)',
    ];
    for (let i = 0; i < 65; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rad = size * (0.06 + rand() * 0.22);
      const grad = aCtx.createRadialGradient(cx, cy, rad * 0.1, cx, cy, rad);
      const col = mineralColors[Math.floor(rand() * mineralColors.length)];
      grad.addColorStop(0, col);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      aCtx.fillStyle = grad;
      aCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);

      // Rocky crystalline bump topography
      const hv = Math.round(92 + rand() * 74);
      const hGrad = hCtx.createRadialGradient(cx, cy, 4, cx, cy, rad * 0.75);
      hGrad.addColorStop(0, `rgba(${hv},${hv},${hv},0.55)`);
      hGrad.addColorStop(1, 'rgba(128,128,128,0)');
      hCtx.fillStyle = hGrad;
      hCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
    }

    // Iridescent Fire-Opal prism flashes (cyan, fiery orange-gold, emerald, electric violet!)
    const fireColors = [
      accentHex,
      '#22d3ee',
      '#fb923c',
      '#34d399',
      '#f43f5e',
      '#60a5fa',
      '#facc15',
    ];
    for (let i = 0; i < 38; i++) {
      const cx = size * (0.16 + rand() * 0.68);
      const cy = size * (0.14 + rand() * 0.72);
      const rx = size * (0.02 + rand() * 0.08);
      const ry = size * (0.015 + rand() * 0.055);
      const col = fireColors[Math.floor(rand() * fireColors.length)];

      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.rotate(rand() * Math.PI);
      const g = aCtx.createRadialGradient(0, 0, 1, 0, 0, Math.max(rx, ry));
      g.addColorStop(0, col);
      g.addColorStop(0.55, `${col}88`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      aCtx.fillStyle = g;
      aCtx.scale(1, ry / rx);
      aCtx.beginPath();
      aCtx.arc(0, 0, rx, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();
    }

    // Fine crystalline mineral facets
    for (let i = 0; i < 240; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const s = 3 + rand() * 11;
      const hi = rand() > 0.5;
      hCtx.fillStyle = hi ? 'rgba(182,182,182,0.28)' : 'rgba(72,72,72,0.28)';
      hCtx.fillRect(x, y, s, s * 0.7);
    }
  }

  const normCanvas = heightToNormalCanvas(hCanvas, 2.2);
  return {
    opalMap: makeTexture(aCanvas, true),
    opalNormalMap: makeTexture(normCanvas, false),
  };
}

/**
 * Generates woven nylon twill strap texture for Beyond / ESCO / M22 lanyards.
 */
function buildLanyardTextures(
  accentHex: string,
  style: 'leather' | 'nylon' | 'esco-nylon'
): { lanyardMap: THREE.CanvasTexture; lanyardNormalMap: THREE.CanvasTexture } {
  const size = 256;
  const [aCanvas, aCtx] = createCanvas(size, size);
  const [hCanvas, hCtx] = createCanvas(size, size);

  aCtx.fillStyle = style === 'leather' ? '#191a1d' : accentHex;
  aCtx.fillRect(0, 0, size, size);

  hCtx.fillStyle = 'rgb(128,128,128)';
  hCtx.fillRect(0, 0, size, size);

  if (style === 'leather') {
    const rand = mulberry32(319);
    for (let i = 0; i < 3200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.5 + rand() * 3.5;
      const hi = rand() > 0.5;
      aCtx.fillStyle = hi ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();

      hCtx.fillStyle = hi ? 'rgba(155,155,155,0.4)' : 'rgba(98,98,98,0.4)';
      hCtx.beginPath();
      hCtx.arc(x, y, r, 0, Math.PI * 2);
      hCtx.fill();
    }
  } else {
    // Tight herringbone / ribbed nylon twill weave
    for (let y = 0; y < size; y += 5) {
      aCtx.fillStyle = 'rgba(0,0,0,0.095)';
      aCtx.fillRect(0, y, size, 2.2);
      hCtx.fillStyle = 'rgb(96,96,96)';
      hCtx.fillRect(0, y, size, 2.2);
      hCtx.fillStyle = 'rgb(162,162,162)';
      hCtx.fillRect(0, y + 2.5, size, 2.2);
    }
    for (let x = 0; x < size; x += 9) {
      aCtx.fillStyle = 'rgba(255,255,255,0.04)';
      aCtx.fillRect(x, 0, 2.8, size);
    }
    aCtx.fillStyle = 'rgba(0,0,0,0.16)';
    aCtx.fillRect(0, 0, 12, size);
    aCtx.fillRect(size - 12, 0, 12, size);

    // Subtle crisp woven white modular emblem on ESCO strap (Inspo #2!)
    if (style === 'esco-nylon') {
      aCtx.save();
      aCtx.fillStyle = 'rgba(255,255,255,0.92)';
      const gx = size * 0.34;
      const gy = size * 0.4;
      const cell = 12;
      const pattern = [
        [1, 1, 1, 0, 1, 1],
        [1, 0, 1, 1, 0, 1],
        [1, 1, 0, 1, 1, 1],
        [0, 1, 1, 1, 0, 1],
        [1, 1, 1, 0, 1, 1],
      ];
      pattern.forEach((row, ry) => {
        row.forEach((bit, rx) => {
          if (bit) {
            aCtx.fillRect(gx + rx * (cell + 2), gy + ry * (cell + 2), cell, cell);
          }
        });
      });
      aCtx.restore();
    }
  }

  const normCanvas = heightToNormalCanvas(hCanvas, style === 'leather' ? 1.4 : 2.1);
  const lanyardMap = makeTexture(aCanvas, true);
  const lanyardNormalMap = makeTexture(normCanvas, false);

  lanyardMap.wrapS = THREE.RepeatWrapping;
  lanyardMap.wrapT = THREE.RepeatWrapping;
  lanyardMap.repeat.set(1, style === 'esco-nylon' ? 4 : 5);

  lanyardNormalMap.wrapS = THREE.RepeatWrapping;
  lanyardNormalMap.wrapT = THREE.RepeatWrapping;
  lanyardNormalMap.repeat.set(1, style === 'esco-nylon' ? 4 : 5);

  return { lanyardMap, lanyardNormalMap };
}

/**
 * Main procedural PBR texture studio generator for all 8 presets + custom Figma artwork!
 */
export function generateCardTextures(
  presetId: PresetId,
  data: CardData,
  material: MaterialConfig,
  artwork: CustomArtworkImages,
  resolution = 1024
): GeneratedCardTextures {
  const isVertical =
    presetId === 'beyond' ||
    presetId === 'm22' ||
    presetId === 'prism' ||
    presetId === 'esco';
  const isSquare = presetId === 'kairos';
  const isTin = presetId === 'a24';

  const w = isVertical ? Math.round(resolution * 0.68) : resolution;
  const h = isVertical
    ? resolution
    : isSquare
      ? Math.round(resolution * 0.94)
      : isTin
        ? Math.round(resolution * 0.763)
        : Math.round(resolution * 0.632);

  const [fAlbedo, fACtx] = createCanvas(w, h);
  const [fHeight, fHCtx] = createCanvas(w, h);
  const [fRough, fRCtx] = createCanvas(w, h);

  const [bAlbedo, bACtx] = createCanvas(w, h);
  const [bHeight, bHCtx] = createCanvas(w, h);
  const [bRough, bRCtx] = createCanvas(w, h);

  const s = w / 1024;
  const customLogo = artwork.logo;
  let hasFrontAlpha = false;
  let hasBackAlpha = false;

  // =========================================================================
  // PRESET 1: QUANTUM — Brushed Titanium Front + Blind-Debossed Cotton Back
  // =========================================================================
  if (presetId === 'quantum') {
    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor,
      material.roughness,
      material.finish,
      101
    );

    const brandText = (data.brand || 'quantum').trim();
    const fontSize = Math.round(Math.min(138, (760 / Math.max(4, brandText.length)) * 1.45) * s);
    const brandFont = `600 ${fontSize}px "Space Grotesk", "Inter", sans-serif`;

    if (!artwork.front) {
      if (customLogo) {
        drawCustomLogoIntoMaps(
          customLogo,
          fACtx,
          fHCtx,
          fRCtx,
          w * 0.5,
          h * 0.5,
          w * 0.55 * data.logoScale,
          h * 0.48 * data.logoScale,
          'emboss-metal'
        );
      } else {
        drawBeveledHeightText(fHCtx, brandText, w * 0.5, h * 0.5, {
          font: brandFont,
          direction: 'deboss',
          depth: 0.92,
          bevelBlur: 4.5 * s,
        });

        fACtx.save();
        fACtx.font = brandFont;
        fACtx.textAlign = 'center';
        fACtx.textBaseline = 'middle';
        fACtx.fillStyle = 'rgba(0,0,0,0.08)';
        fACtx.fillText(brandText, w * 0.5, h * 0.5);
        fACtx.restore();

        fRCtx.save();
        fRCtx.font = brandFont;
        fRCtx.textAlign = 'center';
        fRCtx.textBaseline = 'middle';
        fRCtx.fillStyle = 'rgb(115,115,115)';
        fRCtx.fillText(brandText, w * 0.5, h * 0.5);
        fRCtx.restore();
      }
    }

    paintCottonPaperBase(bACtx, bHCtx, bRCtx, w, h, material.secondaryColor, 202);

    if (!artwork.back) {
      bHCtx.save();
      bHCtx.translate(w * 0.5, h * 0.52);
      bHCtx.scale(-1, 1);
      drawBeveledHeightText(bHCtx, brandText, 0, 0, {
        font: brandFont,
        direction: 'emboss',
        depth: 0.72,
        bevelBlur: 5 * s,
      });
      bHCtx.restore();

      bACtx.save();
      bACtx.translate(w * 0.5, h * 0.52);
      bACtx.scale(-1, 1);
      bACtx.font = brandFont;
      bACtx.textAlign = 'center';
      bACtx.textBaseline = 'middle';
      bACtx.fillStyle = 'rgba(130,124,114,0.085)';
      bACtx.fillText(brandText, 2 * s, 2 * s);
      bACtx.restore();

      const ink = material.textColor || '#18181b';
      bACtx.save();
      bACtx.fillStyle = ink;
      bACtx.textBaseline = 'top';
      bACtx.textAlign = 'left';

      const metaFont = `500 ${Math.round(21 * s)}px "Inter", sans-serif`;
      const metaSmall = `500 ${Math.round(19 * s)}px "Inter", sans-serif`;
      bACtx.font = metaFont;

      const padX = w * 0.062;
      const topY = h * 0.085;
      drawWrappedText(bACtx, (data.role || '').toUpperCase(), padX, topY, w * 0.34, 28 * s, 2);
      drawWrappedText(
        bACtx,
        (data.tagline || '').toUpperCase(),
        w * 0.44,
        topY,
        w * 0.38,
        28 * s,
        2
      );

      const botY = h * 0.81;
      bACtx.font = metaSmall;
      bACtx.fillText((data.phone || '').toUpperCase(), padX, botY);
      bACtx.fillText((data.email || '').toUpperCase(), padX, botY + 29 * s);

      bACtx.fillText((data.website || '').toUpperCase(), w * 0.44, botY);
      bACtx.fillText((data.name || '').toUpperCase(), w * 0.44, botY + 29 * s);

      bACtx.font = `700 ${Math.round(68 * s)}px "Space Grotesk", sans-serif`;
      bACtx.textAlign = 'right';
      bACtx.textBaseline = 'bottom';
      bACtx.fillText((data.badgeNumber || 'Q').slice(0, 2).toUpperCase(), w - padX, h - h * 0.075);
      bACtx.restore();
    }
  }

  // =========================================================================
  // PRESET 2: ROSSMASON — Obsidian Satin Metal + Monumental Edge Emboss
  // =========================================================================
  else if (presetId === 'ross') {
    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor,
      material.roughness,
      material.finish,
      303
    );

    if (!artwork.front) {
      const brand = (data.brand || 'ROSSMASON').toUpperCase();
      const bigSize = Math.round(Math.min(148, (920 / Math.max(5, brand.length)) * 1.48) * s);
      const bigFont = `700 ${bigSize}px "Syne", "Space Grotesk", sans-serif`;

      drawBeveledHeightText(fHCtx, brand, w * 0.5, h * 0.83, {
        font: bigFont,
        direction: 'deboss',
        depth: 0.96,
        bevelBlur: 4.5 * s,
      });

      fRCtx.save();
      fRCtx.font = bigFont;
      fRCtx.textAlign = 'center';
      fRCtx.textBaseline = 'middle';
      fRCtx.fillStyle = 'rgb(28,28,28)';
      fRCtx.fillText(brand, w * 0.5, h * 0.83);
      fRCtx.restore();

      fACtx.save();
      fACtx.font = bigFont;
      fACtx.textAlign = 'center';
      fACtx.textBaseline = 'middle';
      fACtx.fillStyle = 'rgba(0,0,0,0.34)';
      fACtx.fillText(brand, w * 0.5, h * 0.83);
      fACtx.restore();

      if (customLogo) {
        drawCustomLogoIntoMaps(
          customLogo,
          fACtx,
          fHCtx,
          fRCtx,
          w * 0.16,
          h * 0.24,
          w * 0.2 * data.logoScale,
          h * 0.22 * data.logoScale,
          'emboss-metal'
        );
      }

      const smallFont = `500 ${Math.round(20 * s)}px "Space Grotesk", sans-serif`;
      drawBeveledHeightText(fHCtx, (data.name || '').toUpperCase(), w * 0.92, h * 0.14, {
        font: smallFont,
        align: 'right',
        direction: 'deboss',
        depth: 0.65,
        bevelBlur: 1.8 * s,
      });
      fACtx.save();
      fACtx.font = smallFont;
      fACtx.textAlign = 'right';
      fACtx.fillStyle = 'rgba(255,255,255,0.46)';
      fACtx.fillText((data.name || '').toUpperCase(), w * 0.92, h * 0.14);
      fACtx.fillStyle = 'rgba(255,255,255,0.3)';
      fACtx.font = `400 ${Math.round(17 * s)}px "Inter", sans-serif`;
      fACtx.fillText((data.role || '').toUpperCase(), w * 0.92, h * 0.2);
      fACtx.restore();
    }

    paintBrushedMetalBase(
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      material.secondaryColor || material.baseColor,
      material.roughness + 0.03,
      material.finish,
      309
    );

    if (!artwork.back) {
      const engFont = `500 ${Math.round(21 * s)}px "Space Grotesk", "Inter", sans-serif`;
      const linesBL = [(data.email || '').toUpperCase(), (data.website || '').toUpperCase()];
      linesBL.forEach((line, i) => {
        const ly = h * 0.78 + i * 30 * s;
        drawBeveledHeightText(bHCtx, line, w * 0.08, ly, {
          font: engFont,
          align: 'left',
          direction: 'deboss',
          depth: 0.72,
          bevelBlur: 1.8 * s,
        });
        bACtx.save();
        bACtx.font = engFont;
        bACtx.textAlign = 'left';
        bACtx.textBaseline = 'middle';
        bACtx.fillStyle = 'rgba(238,240,245,0.56)';
        bACtx.fillText(line, w * 0.08, ly);
        bACtx.restore();
      });

      const linesTR = [(data.location || '').toUpperCase(), (data.phone || '').toUpperCase()];
      linesTR.forEach((line, i) => {
        const ly = h * 0.16 + i * 30 * s;
        drawBeveledHeightText(bHCtx, line, w * 0.92, ly, {
          font: engFont,
          align: 'right',
          direction: 'deboss',
          depth: 0.72,
          bevelBlur: 1.8 * s,
        });
        bACtx.save();
        bACtx.font = engFont;
        bACtx.textAlign = 'right';
        bACtx.textBaseline = 'middle';
        bACtx.fillStyle = 'rgba(238,240,245,0.48)';
        bACtx.fillText(line, w * 0.92, ly);
        bACtx.restore();
      });
    }
  }

  // =========================================================================
  // PRESET 3: BEYOND — Swiss Modular Editorial Card Inside CNC Frame
  // =========================================================================
  else if (presetId === 'beyond') {
    const sv = w / 700;
    paintCottonPaperBase(fACtx, fHCtx, fRCtx, w, h, material.secondaryColor || '#e7e7e4', 404);
    fRCtx.fillStyle = 'rgb(168,168,168)';
    fRCtx.fillRect(0, 0, w, h);

    const pad = w * 0.055;
    const innerW = w - pad * 2;
    const headerTop = h * 0.135;
    const headerH = h * 0.175;
    const splitX = pad + innerW * 0.44;
    const bottomSplitY = headerTop + headerH + h * 0.43;
    const bTitle = data.brand || 'beyond.';

    if (!artwork.front) {
      fACtx.strokeStyle = 'rgba(20,20,22,0.55)';
      fACtx.lineWidth = Math.max(1.5, 2 * sv);

      fACtx.beginPath();
      fACtx.moveTo(pad, headerTop + headerH);
      fACtx.lineTo(w - pad, headerTop + headerH);
      fACtx.stroke();

      const barcodeX = w - pad - innerW * 0.22;
      fACtx.beginPath();
      fACtx.moveTo(barcodeX, headerTop);
      fACtx.lineTo(barcodeX, headerTop + headerH);
      fACtx.stroke();

      const bSize = Math.round(Math.min(92, (420 / Math.max(4, bTitle.length)) * 1.4) * sv);
      fACtx.save();
      fACtx.fillStyle = material.textColor || '#141416';
      fACtx.font = `600 ${bSize}px "Space Grotesk", "Inter", sans-serif`;
      fACtx.textAlign = 'left';
      fACtx.textBaseline = 'middle';
      fACtx.fillText(bTitle, pad + 18 * sv, headerTop + headerH * 0.54);
      fACtx.restore();

      drawBeveledHeightText(fHCtx, bTitle, pad + 18 * sv, headerTop + headerH * 0.54, {
        font: `600 ${bSize}px "Space Grotesk", "Inter", sans-serif`,
        align: 'left',
        direction: 'deboss',
        depth: 0.45,
        bevelBlur: 2 * sv,
      });

      drawBarcode(
        fACtx,
        barcodeX + 16 * sv,
        headerTop + 14 * sv,
        w - pad - barcodeX - 28 * sv,
        headerH - 28 * sv,
        '#1e1e22',
        true
      );

      const midTop = headerTop + headerH;
      const midH = h - pad - midTop;
      fACtx.fillStyle = '#141416';
      fACtx.fillRect(pad, midTop, splitX - pad, midH);
      fRCtx.fillStyle = 'rgb(195,195,195)';
      fRCtx.fillRect(pad, midTop, splitX - pad, midH);

      if (customLogo) {
        drawCustomLogoIntoMaps(
          customLogo,
          fACtx,
          fHCtx,
          fRCtx,
          pad + (splitX - pad) * 0.5,
          midTop + midH * 0.48,
          (splitX - pad) * 0.65 * data.logoScale,
          midH * 0.35 * data.logoScale,
          'print-light'
        );
      } else {
        fACtx.save();
        fACtx.fillStyle = 'rgba(255,255,255,0.62)';
        fACtx.font = `500 ${Math.round(14 * sv)}px "JetBrains Mono", monospace`;
        fACtx.fillText((data.name || '').toUpperCase(), pad + 18 * sv, h - pad - 56 * sv);
        fACtx.fillStyle = 'rgba(255,255,255,0.38)';
        fACtx.font = `400 ${Math.round(12 * sv)}px "JetBrains Mono", monospace`;
        fACtx.fillText((data.role || '').toUpperCase(), pad + 18 * sv, h - pad - 34 * sv);
        fACtx.restore();
      }

      const descX = splitX + 20 * sv;
      const descW = w - pad - descX - 14 * sv;
      fACtx.save();
      fACtx.fillStyle = '#18181b';
      fACtx.font = `600 ${Math.round(19 * sv)}px "Inter", sans-serif`;
      fACtx.textAlign = 'left';
      fACtx.textBaseline = 'top';
      fACtx.fillText('Description', descX, midTop + 26 * sv);

      fACtx.font = `500 ${Math.round(16 * sv)}px "JetBrains Mono", monospace`;
      fACtx.textAlign = 'right';
      fACtx.fillText('┤', w - pad - 14 * sv, midTop + 26 * sv);

      fACtx.textAlign = 'left';
      fACtx.fillStyle = 'rgba(24,24,27,0.72)';
      fACtx.font = `400 ${Math.round(14.5 * sv)}px "Inter", sans-serif`;
      drawWrappedText(fACtx, data.description || '', descX, midTop + 62 * sv, descW, 22 * sv, 14);
      fACtx.restore();

      fACtx.strokeStyle = 'rgba(20,20,22,0.55)';
      fACtx.lineWidth = Math.max(1.5, 2 * sv);
      fACtx.beginPath();
      fACtx.moveTo(splitX, bottomSplitY);
      fACtx.lineTo(w - pad, bottomSplitY);
      fACtx.stroke();

      const subSplitX = w - pad - innerW * 0.14;
      fACtx.beginPath();
      fACtx.moveTo(subSplitX, bottomSplitY);
      fACtx.lineTo(subSplitX, h - pad);
      fACtx.stroke();

      const numStr = (data.badgeNumber || '07.').replace(/\.$/, '');
      const numCenterX = splitX + (subSplitX - splitX) * 0.5;
      const numCenterY = bottomSplitY + (h - pad - bottomSplitY) * 0.48;
      fACtx.save();
      fACtx.translate(numCenterX, numCenterY);
      fACtx.rotate(Math.PI / 2);
      fACtx.font = `600 ${Math.round(112 * sv)}px "Space Grotesk", sans-serif`;
      fACtx.fillStyle = '#141416';
      fACtx.textAlign = 'center';
      fACtx.textBaseline = 'middle';
      fACtx.fillText(numStr, -12 * sv, 0);

      const numMetrics = fACtx.measureText(numStr);
      fACtx.fillStyle = material.accentColor || '#ff5a14';
      fACtx.beginPath();
      fACtx.arc(numMetrics.width * 0.5 + 8 * sv, 28 * sv, 13 * sv, 0, Math.PI * 2);
      fACtx.fill();
      fACtx.restore();
    }

    paintBrushedMetalBase(bACtx, bHCtx, bRCtx, w, h, '#191a1e', 0.34, 'satin-anodized', 409);
    if (!artwork.back) {
      bACtx.save();
      bACtx.strokeStyle = 'rgba(255,255,255,0.16)';
      bACtx.lineWidth = 1.5 * sv;
      bACtx.strokeRect(pad, headerTop, innerW, h - pad - headerTop);

      bACtx.fillStyle = '#f4f4f5';
      bACtx.font = `600 ${Math.round(32 * sv)}px "Space Grotesk", sans-serif`;
      bACtx.fillText(bTitle, pad + 26 * sv, headerTop + 62 * sv);

      bACtx.fillStyle = material.accentColor || '#ff5a14';
      bACtx.fillRect(pad + 26 * sv, headerTop + 92 * sv, 48 * sv, 6 * sv);

      bACtx.fillStyle = 'rgba(255,255,255,0.78)';
      bACtx.font = `500 ${Math.round(18 * sv)}px "JetBrains Mono", monospace`;
      const backMeta = [
        `HOLDER  // ${(data.name || '').toUpperCase()}`,
        `ROLE    // ${(data.role || '').toUpperCase()}`,
        `LOC     // ${(data.location || '').toUpperCase()}`,
        `MAIL    // ${(data.email || '').toUpperCase()}`,
        `WEB     // ${(data.website || '').toUpperCase()}`,
        `TEL     // ${(data.phone || '').toUpperCase()}`,
      ];
      backMeta.forEach((line, idx) => {
        bACtx.fillText(line, pad + 26 * sv, headerTop + 165 * sv + idx * 42 * sv);
      });

      drawBarcode(
        bACtx,
        pad + 26 * sv,
        h - pad - 110 * sv,
        innerW - 52 * sv,
        68 * sv,
        'rgba(255,255,255,0.7)',
        false
      );
      bACtx.restore();
    }
  }

  // =========================================================================
  // PRESET 4: M22 — Stealth Matte-Black Badge + Diagonal Micro-Hatch Matrix
  // =========================================================================
  else if (presetId === 'm22') {
    const sv = w / 680;
    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor || '#0c0d0f',
      material.roughness,
      material.finish,
      505
    );

    const padX = w * 0.088;
    const brandStr = data.brand || 'M22.';

    if (!artwork.front) {
      const titleSize = Math.round(Math.min(72, (280 / Math.max(3, brandStr.length)) * 1.1) * sv);
      fACtx.save();
      fACtx.fillStyle = material.textColor || '#f4f4f5';
      fACtx.font = `700 ${titleSize}px "Space Grotesk", "Inter", sans-serif`;
      fACtx.textAlign = 'left';
      fACtx.textBaseline = 'top';
      fACtx.fillText(brandStr, padX, h * 0.165);

      fRCtx.save();
      fRCtx.font = `700 ${titleSize}px "Space Grotesk", "Inter", sans-serif`;
      fRCtx.textAlign = 'left';
      fRCtx.textBaseline = 'top';
      fRCtx.fillStyle = 'rgb(45,45,45)';
      fRCtx.fillText(brandStr, padX, h * 0.165);
      fRCtx.restore();

      fACtx.font = `500 ${Math.round(17 * sv)}px "Inter", sans-serif`;
      fACtx.fillStyle = 'rgba(244,244,245,0.88)';
      drawWrappedText(
        fACtx,
        (data.role || 'PERFORMANCE MARKETING').toUpperCase(),
        w * 0.65,
        h * 0.18,
        w * 0.27,
        24 * sv,
        3
      );

      const cols = 30;
      const rows = 20;
      const gridX = padX;
      const gridY = h * 0.295;
      const gridW = w - padX * 2;
      const gridH = h * 0.49;
      const stepX = gridW / (cols - 1);
      const stepY = gridH / (rows - 1);

      if (customLogo) {
        drawCustomLogoIntoMaps(
          customLogo,
          fACtx,
          fHCtx,
          fRCtx,
          w * 0.5,
          gridY + gridH * 0.45,
          gridW * 0.6 * data.logoScale,
          gridH * 0.55 * data.logoScale,
          'print-light'
        );
      }

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const nx = c / (cols - 1);
          const ny = r / (rows - 1);
          const fade = Math.max(0, Math.min(1, 1.08 - ny * 0.92 + (nx - 0.5) * 0.45));
          const alpha = Math.pow(fade, 1.75) * 0.88;
          if (alpha < 0.03) continue;

          const cx = gridX + c * stepX;
          const cy = gridY + r * stepY;

          fACtx.strokeStyle = `rgba(245,245,248,${alpha.toFixed(3)})`;
          fACtx.lineWidth = Math.max(1.2, 2.2 * sv);
          fACtx.beginPath();
          fACtx.moveTo(cx - 3.5 * sv, cy + 7.5 * sv);
          fACtx.lineTo(cx + 3.5 * sv, cy - 7.5 * sv);
          fACtx.stroke();

          fHCtx.strokeStyle = `rgba(165,165,165,${(alpha * 0.55).toFixed(3)})`;
          fHCtx.lineWidth = Math.max(1.2, 2.2 * sv);
          fHCtx.beginPath();
          fHCtx.moveTo(cx - 3.5 * sv, cy + 7.5 * sv);
          fHCtx.lineTo(cx + 3.5 * sv, cy - 7.5 * sv);
          fHCtx.stroke();

          fRCtx.strokeStyle = `rgba(45,45,45,${(alpha * 0.8).toFixed(3)})`;
          fRCtx.lineWidth = 2.6 * sv;
          fRCtx.beginPath();
          fRCtx.moveTo(cx - 3.5 * sv, cy + 7.5 * sv);
          fRCtx.lineTo(cx + 3.5 * sv, cy - 7.5 * sv);
          fRCtx.stroke();
        }
      }

      fACtx.font = `500 ${Math.round(16 * sv)}px "Inter", sans-serif`;
      fACtx.fillStyle = 'rgba(244,244,245,0.86)';
      fACtx.textAlign = 'left';
      fACtx.textBaseline = 'bottom';
      fACtx.fillText(data.phone || '', padX, h - h * 0.088);

      fACtx.fillStyle = 'rgba(244,244,245,0.68)';
      fACtx.font = `400 ${Math.round(15 * sv)}px "Inter", sans-serif`;
      fACtx.fillText(data.email || '', padX, h - h * 0.056);

      fACtx.textAlign = 'right';
      fACtx.fillStyle = 'rgba(244,244,245,0.72)';
      fACtx.fillText(data.website || '', w - padX, h - h * 0.056);
      fACtx.restore();
    }

    paintBrushedMetalBase(
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      material.baseColor || '#0c0d0f',
      material.roughness + 0.04,
      material.finish,
      509
    );
    if (!artwork.back) {
      bACtx.save();
      bACtx.fillStyle = 'rgba(244,244,245,0.92)';
      bACtx.font = `700 ${Math.round(64 * sv)}px "Space Grotesk", sans-serif`;
      bACtx.textAlign = 'center';
      bACtx.textBaseline = 'middle';
      bACtx.fillText(brandStr, w * 0.5, h * 0.44);

      bACtx.fillStyle = material.accentColor || '#c7a775';
      bACtx.fillRect(w * 0.5 - 26 * sv, h * 0.515, 52 * sv, 3 * sv);

      bACtx.fillStyle = 'rgba(244,244,245,0.76)';
      bACtx.font = `500 ${Math.round(19 * sv)}px "Inter", sans-serif`;
      bACtx.fillText((data.name || '').toUpperCase(), w * 0.5, h * 0.57);

      bACtx.fillStyle = 'rgba(244,244,245,0.45)';
      bACtx.font = `400 ${Math.round(14 * sv)}px "JetBrains Mono", monospace`;
      bACtx.fillText((data.location || '').toUpperCase(), w * 0.5, h * 0.62);
      bACtx.restore();
    }
  }

  // =========================================================================
  // PRESET 5: PRISM — Frosted Acrylic Slab + 3D Metallic Medallion Coin
  // =========================================================================
  else if (presetId === 'prism') {
    const sv = w / 700;
    hasFrontAlpha = true;
    hasBackAlpha = true;
    fACtx.clearRect(0, 0, w, h);
    fHCtx.fillStyle = 'rgb(128,128,128)';
    fHCtx.fillRect(0, 0, w, h);
    fRCtx.fillStyle = 'rgb(115,115,115)';
    fRCtx.fillRect(0, 0, w, h);

    if (!artwork.front) {
      const ink = material.textColor || '#090b10';
      const padX = w * 0.105;
      const brandText = data.brand || 'OpenAI';

      fACtx.save();
      fACtx.fillStyle = ink;
      fACtx.font = `700 ${Math.round(54 * sv)}px "Inter", "Space Grotesk", sans-serif`;
      fACtx.textAlign = 'left';
      fACtx.textBaseline = 'top';
      fACtx.fillText(brandText, padX, h * 0.715);

      fACtx.font = `500 ${Math.round(28 * sv)}px "Inter", sans-serif`;
      fACtx.fillStyle = ink;
      fACtx.fillText(data.role || 'Honored for passing', w * 0.49, h * 0.76);
      fACtx.font = `600 ${Math.round(28 * sv)}px "Inter", sans-serif`;
      fACtx.fillText(data.tagline || '1 Trillion Tokens', w * 0.49, h * 0.802);
      fACtx.restore();

      drawBeveledHeightText(fHCtx, brandText, padX, h * 0.74, {
        font: `700 ${Math.round(54 * sv)}px "Inter", sans-serif`,
        align: 'left',
        direction: 'emboss',
        depth: 0.28,
        bevelBlur: 1.4 * sv,
      });
    }

    bACtx.clearRect(0, 0, w, h);
    bHCtx.fillStyle = 'rgb(128,128,128)';
    bHCtx.fillRect(0, 0, w, h);
    bRCtx.fillStyle = 'rgb(145,145,145)';
    bRCtx.fillRect(0, 0, w, h);

    if (!artwork.back) {
      bACtx.save();
      bACtx.fillStyle = 'rgba(15,17,22,0.72)';
      bACtx.font = `600 ${Math.round(19 * sv)}px "JetBrains Mono", monospace`;
      bACtx.textAlign = 'center';
      bACtx.textBaseline = 'middle';
      bACtx.fillText((data.name || 'MILESTONE PLAQUE').toUpperCase(), w * 0.5, h * 0.44);
      bACtx.font = `500 ${Math.round(16 * sv)}px "JetBrains Mono", monospace`;
      bACtx.fillText(`${data.website || ''}  ·  ${data.phone || ''}`.trim(), w * 0.5, h * 0.5);
      bACtx.fillText(data.email || '', w * 0.5, h * 0.55);
      bACtx.restore();
    }
  }

  // =========================================================================
  // PRESET 6: A24 — Brushed Aluminum Collector Tin + Embossed Spec & Opal Window (Inspo #6)
  // =========================================================================
  else if (presetId === 'a24') {
    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor || '#d8dce2',
      material.roughness,
      material.finish,
      624
    );

    if (!artwork.front) {
      const padX = w * 0.058;

      // Raised embossed perimeter lid lip around the entire tin edge!
      fHCtx.save();
      fHCtx.strokeStyle = 'rgb(224,224,224)';
      fHCtx.lineWidth = 10 * s;
      fHCtx.filter = 'blur(3.5px)';
      fHCtx.beginPath();
      fHCtx.roundRect(14 * s, 14 * s, w - 28 * s, h - 28 * s, 44 * s);
      fHCtx.stroke();
      fHCtx.restore();

      // Center vertical embossed divider line
      drawBeveledLine(fHCtx, fACtx, w * 0.49, h * 0.1, w * 0.49, h * 0.9, 5 * s, 'emboss');

      // Horizontal embossed spec rules on left column
      drawBeveledLine(fHCtx, fACtx, padX, h * 0.165, w * 0.42, h * 0.165, 5.5 * s, 'emboss');
      drawBeveledLine(fHCtx, fACtx, padX, h * 0.34, w * 0.42, h * 0.34, 5.5 * s, 'emboss');
      drawBeveledLine(fHCtx, fACtx, padX, h * 0.515, w * 0.42, h * 0.515, 5.5 * s, 'emboss');

      const embossLeft = (txt: string, yFrac: number, sizePx: number) => {
        const font = `700 ${Math.round(sizePx * s)}px "JetBrains Mono", monospace`;
        drawBeveledHeightText(fHCtx, txt.toUpperCase(), padX, h * yFrac, {
          font,
          align: 'left',
          direction: 'emboss',
          depth: 0.94,
          bevelBlur: 3.0 * s,
        });
        fACtx.save();
        fACtx.font = font;
        fACtx.textAlign = 'left';
        fACtx.textBaseline = 'middle';
        fACtx.fillStyle = 'rgba(255,255,255,0.22)';
        fACtx.fillText(txt.toUpperCase(), padX, h * yFrac);
        fACtx.fillStyle = 'rgba(20,24,30,0.16)';
        fACtx.fillText(txt.toUpperCase(), padX + 1.5 * s, h * yFrac + 2 * s);
        fACtx.restore();
      };

      embossLeft(data.role || 'PUZZLE NUMBER 002', 0.115, 29);
      embossLeft(data.name || 'THE OPAL', 0.215, 28);
      embossLeft(data.tagline || 'FROM UNCUT GEMS (2019)', 0.275, 24);

      embossLeft(data.phone || '100 PIECES · 7.3 × 13 IN', 0.405, 24);
      embossLeft(data.email || 'ARCHIVE@A24FILMS.COM', 0.46, 20);
      embossLeft(data.location || 'A24 NEW YORK, NY', 0.57, 25);

      // Iconic bold embossed bottom-left studio mark (`A24`)
      const markFont = `800 ${Math.round(82 * s)}px "Syne", "Space Grotesk", sans-serif`;
      drawBeveledHeightText(fHCtx, (data.brand || 'A24').toUpperCase(), padX, h * 0.875, {
        font: markFont,
        align: 'left',
        direction: 'emboss',
        depth: 0.98,
        bevelBlur: 3.6 * s,
      });
      fACtx.save();
      fACtx.font = markFont;
      fACtx.textAlign = 'left';
      fACtx.textBaseline = 'middle';
      fACtx.fillStyle = 'rgba(255,255,255,0.24)';
      fACtx.fillText((data.brand || 'A24').toUpperCase(), padX, h * 0.875);
      fACtx.restore();
    }

    // BACK: Clean collector tin rear
    paintBrushedMetalBase(
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      material.baseColor || '#d8dce2',
      material.roughness + 0.03,
      material.finish,
      628
    );
    if (!artwork.back) {
      const backFont = `700 ${Math.round(24 * s)}px "JetBrains Mono", monospace`;
      drawBeveledHeightText(bHCtx, (data.brand || 'A24').toUpperCase(), w * 0.5, h * 0.42, {
        font: `800 ${Math.round(78 * s)}px "Syne", "Space Grotesk", sans-serif`,
        direction: 'deboss',
        depth: 0.85,
        bevelBlur: 3.2 * s,
      });
      drawBeveledHeightText(
        bHCtx,
        `${data.location || 'NEW YORK, NY'}  //  ${data.website || 'A24FILMS.COM'}`.toUpperCase(),
        w * 0.5,
        h * 0.58,
        {
          font: backFont,
          direction: 'deboss',
          depth: 0.72,
          bevelBlur: 2.2 * s,
        }
      );
      bACtx.save();
      bACtx.font = backFont;
      bACtx.textAlign = 'center';
      bACtx.textBaseline = 'middle';
      bACtx.fillStyle = 'rgba(20,24,30,0.3)';
      bACtx.fillText(
        `${data.location || 'NEW YORK, NY'}  //  ${data.website || 'A24FILMS.COM'}`.toUpperCase(),
        w * 0.5,
        h * 0.58
      );
      bACtx.restore();
    }
  }

  // =========================================================================
  // PRESET 7: ESCO — Minimal Bead-Blasted Aluminum Badge + Curved Orange Lanyard (Inspo #2)
  // =========================================================================
  else if (presetId === 'esco') {
    const sv = w / 680;
    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor || '#bcc1c8',
      material.roughness,
      material.finish,
      812
    );

    if (!artwork.front) {
      const ink = material.textColor || '#ffffff';
      const padX = w * 0.12;

      if (customLogo) {
        drawCustomLogoIntoMaps(
          customLogo,
          fACtx,
          fHCtx,
          fRCtx,
          w * 0.5,
          h * 0.48,
          w * 0.55 * data.logoScale,
          h * 0.4 * data.logoScale,
          'print-light'
        );
      } else {
        // Signature stacked modular condensed white wordmark top-left (Inspo #2 `ESCO / GARE / CATO`)
        const drawStackedBlock = (
          lines: string[],
          x: number,
          y: number,
          align: CanvasTextAlign
        ) => {
          fACtx.save();
          fACtx.fillStyle = ink;
          fACtx.font = `800 ${Math.round(40 * sv)}px "Space Grotesk", "Inter", sans-serif`;
          fACtx.textAlign = align;
          fACtx.textBaseline = 'top';
          lines.forEach((ln, idx) => {
            fACtx.fillText(ln.toUpperCase(), x, y + idx * 38 * sv);
            drawBeveledHeightText(fHCtx, ln.toUpperCase(), x, y + idx * 38 * sv + 18 * sv, {
              font: `800 ${Math.round(40 * sv)}px "Space Grotesk", "Inter", sans-serif`,
              align,
              direction: 'emboss',
              depth: 0.35,
              bevelBlur: 1.5 * sv,
            });
          });
          // Tiny micro-pixel barcode accent underneath each block
          const bx = align === 'left' ? x : x - 96 * sv;
          const by = y + lines.length * 38 * sv + 6 * sv;
          drawBarcode(fACtx, bx, by, 96 * sv, 9 * sv, ink, false);
          fACtx.restore();
        };

        const roleParts = (data.role || 'GARE CATO').split(/\s+/);
        drawStackedBlock(
          [data.brand || 'ESCO', roleParts[0] || 'GARE', roleParts.slice(1).join(' ') || 'CATO'],
          padX,
          h * 0.145,
          'left'
        );

        const nameParts = (data.name || 'ESOM CASIE').split(/\s+/);
        drawStackedBlock(
          [nameParts[0] || 'ESOM', nameParts.slice(1).join(' ') || 'CASIE'],
          w - padX,
          h * 0.77,
          'right'
        );
      }
    }

    // BACK: Bead-blasted aluminum with crisp technical credentials
    paintBrushedMetalBase(
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      material.baseColor || '#bcc1c8',
      material.roughness + 0.02,
      material.finish,
      819
    );
    if (!artwork.back) {
      const padX = w * 0.12;
      bACtx.save();
      bACtx.fillStyle = 'rgba(255,255,255,0.92)';
      bACtx.font = `700 ${Math.round(36 * sv)}px "Space Grotesk", sans-serif`;
      bACtx.fillText((data.brand || 'ESCO').toUpperCase(), padX, h * 0.22);

      bACtx.fillStyle = material.accentColor || '#e84819';
      bACtx.fillRect(padX, h * 0.255, 58 * sv, 6 * sv);

      bACtx.fillStyle = 'rgba(20,22,26,0.78)';
      bACtx.font = `600 ${Math.round(17 * sv)}px "JetBrains Mono", monospace`;
      const rows = [
        (data.name || '').toUpperCase(),
        (data.tagline || '').toUpperCase(),
        (data.phone || '').toUpperCase(),
        (data.email || '').toUpperCase(),
        (data.website || '').toUpperCase(),
        (data.location || '').toUpperCase(),
      ].filter(Boolean);
      rows.forEach((r, idx) => {
        bACtx.fillText(r, padX, h * 0.34 + idx * 38 * sv);
      });
      drawBarcode(bACtx, padX, h * 0.79, w - padX * 2, 54 * sv, 'rgba(20,22,26,0.68)', false);
      bACtx.restore();
    }
  }

  // =========================================================================
  // PRESET 8: KAIROS — Heavy Stamped Raw Stainless Steel Plaque (Inspo #5,#7)
  // =========================================================================
  else if (presetId === 'kairos') {
    const sk = w / 960;
    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor || '#c9cdd2',
      material.roughness,
      material.finish,
      707
    );

    if (!artwork.front) {
      const inset = 54 * sk;
      fHCtx.save();
      fHCtx.strokeStyle = 'rgb(74,74,74)';
      fHCtx.lineWidth = 4 * sk;
      fHCtx.filter = 'blur(2px)';
      fHCtx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      fHCtx.restore();

      fACtx.save();
      fACtx.strokeStyle = 'rgba(0,0,0,0.12)';
      fACtx.lineWidth = 2.5 * sk;
      fACtx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
      fACtx.restore();

      const stampText = (
        txt: string,
        x: number,
        y: number,
        sizePx: number,
        align: CanvasTextAlign = 'center'
      ) => {
        const font = `700 ${Math.round(sizePx * sk)}px "JetBrains Mono", monospace`;
        drawBeveledHeightText(fHCtx, txt.toUpperCase(), x, y, {
          font,
          align,
          direction: 'deboss',
          depth: 0.98,
          bevelBlur: 3.5 * sk,
        });

        fACtx.save();
        fACtx.font = font;
        fACtx.textAlign = align;
        fACtx.textBaseline = 'middle';
        fACtx.fillStyle = 'rgba(18,20,24,0.34)';
        fACtx.fillText(txt.toUpperCase(), x, y);
        fACtx.fillStyle = 'rgba(255,255,255,0.22)';
        fACtx.fillText(txt.toUpperCase(), x + 1.5 * sk, y + 1.5 * sk);
        fACtx.restore();

        fRCtx.save();
        fRCtx.font = font;
        fRCtx.textAlign = align;
        fRCtx.textBaseline = 'middle';
        fRCtx.fillStyle = 'rgb(165,165,165)';
        fRCtx.fillText(txt.toUpperCase(), x, y);
        fRCtx.restore();
      };

      stampText(data.role || '900 BARTON SPRINGS RD', w * 0.5, h * 0.16, 40);
      stampText(data.location || 'AUSTIN — 78704', w * 0.5, h * 0.24, 38);
      stampText(data.phone || 'TX / USA', w * 0.5, h * 0.315, 36);

      [0.32, 0.395, 0.47].forEach((ry) => {
        stampText('X', w * 0.145, h * ry, 28);
        stampText('X', w * 0.855, h * ry, 28);
      });

      if (customLogo) {
        drawCustomLogoIntoMaps(
          customLogo,
          fACtx,
          fHCtx,
          fRCtx,
          w * 0.5,
          h * 0.53,
          w * 0.42 * data.logoScale,
          h * 0.24 * data.logoScale,
          'emboss-metal'
        );
      } else {
        stampText(data.brand || 'SHAKEOUT RUN', w * 0.5, h * 0.52, 46);
        stampText(data.badgeNumber || '02 14 26', w * 0.5, h * 0.61, 42);
      }

      stampText(data.tagline || '11AM · AUSTIN MARATHON', w * 0.5, h * 0.71, 32);
      stampText(data.name || 'KAIROS × F88', w * 0.5, h * 0.805, 36);

      const drawCornerChevron = (
        ctx: CanvasRenderingContext2D,
        color: string,
        lineW: number,
        blur = 0
      ) => {
        ctx.save();
        ctx.translate(w * 0.17, h * 0.84);
        ctx.strokeStyle = color;
        ctx.lineWidth = lineW;
        ctx.lineJoin = 'miter';
        if (blur) ctx.filter = `blur(${blur}px)`;
        ctx.beginPath();
        ctx.moveTo(-46 * sk, 28 * sk);
        ctx.lineTo(0, -34 * sk);
        ctx.lineTo(46 * sk, 28 * sk);
        ctx.moveTo(-22 * sk, 28 * sk);
        ctx.lineTo(0, -2 * sk);
        ctx.lineTo(22 * sk, 28 * sk);
        ctx.stroke();
        ctx.restore();
      };
      drawCornerChevron(fHCtx, 'rgb(30,30,30)', 12 * sk, 3 * sk);
      drawCornerChevron(fACtx, 'rgba(18,20,24,0.32)', 9 * sk, 0);

      stampText('88', w * 0.83, h * 0.84, 72);
    }

    paintBrushedMetalBase(
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      material.baseColor || '#c9cdd2',
      material.roughness + 0.04,
      material.finish,
      719
    );
    if (!artwork.back) {
      const stampBack = (txt: string, yFrac: number, sz: number) => {
        const font = `700 ${Math.round(sz * sk)}px "JetBrains Mono", monospace`;
        drawBeveledHeightText(bHCtx, txt.toUpperCase(), w * 0.5, h * yFrac, {
          font,
          direction: 'deboss',
          depth: 0.88,
          bevelBlur: 3 * sk,
        });
        bACtx.save();
        bACtx.font = font;
        bACtx.textAlign = 'center';
        bACtx.textBaseline = 'middle';
        bACtx.fillStyle = 'rgba(18,20,24,0.32)';
        bACtx.fillText(txt.toUpperCase(), w * 0.5, h * yFrac);
        bACtx.restore();
      };
      stampBack(data.name || 'KAIROS × F88', 0.36, 40);
      stampBack(data.email || 'RUN@KAIROS.CLUB', 0.48, 28);
      stampBack(data.website || 'KAIROS.CLUB', 0.58, 28);
      stampBack(`SERIAL // ${data.badgeNumber || '002'}`, 0.72, 22);
    }
  }

  // =========================================================================
  // COMPOSITE FULL CUSTOM FIGMA / ILLUSTRATOR ARTWORK OVERRIDES (if uploaded!)
  // =========================================================================
  if (artwork.front) {
    compositeFullCustomArtwork(
      artwork.front,
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      data.autoEmbossArtwork,
      data.invertArtworkEmboss
    );
  }
  if (artwork.back) {
    compositeFullCustomArtwork(
      artwork.back,
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      data.autoEmbossArtwork,
      data.invertArtworkEmboss
    );
  }

  // Convert heightmaps to Sobel tangent-space normal maps
  const embossStrength = Math.max(0.2, material.embossDepth);
  const fNormalCanvas = heightToNormalCanvas(fHeight, embossStrength);
  const bNormalCanvas = heightToNormalCanvas(bHeight, embossStrength * 0.85);

  const frontMap = makeTexture(fAlbedo, true);
  const frontNormalMap = makeTexture(fNormalCanvas, false);
  const frontRoughnessMap = makeTexture(fRough, false);

  const backMap = makeTexture(bAlbedo, true);
  const backNormalMap = makeTexture(bNormalCanvas, false);
  const backRoughnessMap = makeTexture(bRough, false);

  let coinMap: THREE.CanvasTexture | undefined;
  let coinNormalMap: THREE.CanvasTexture | undefined;
  let opalMap: THREE.CanvasTexture | undefined;
  let opalNormalMap: THREE.CanvasTexture | undefined;
  let lanyardMap: THREE.CanvasTexture | undefined;
  let lanyardNormalMap: THREE.CanvasTexture | undefined;

  if (presetId === 'prism') {
    const coin = buildPrismCoinTextures(
      material,
      customLogo,
      data.logoScale,
      Math.min(1024, resolution)
    );
    coinMap = coin.coinMap;
    coinNormalMap = coin.coinNormalMap;
  }

  if (presetId === 'a24') {
    const opal = buildOpalGemTextures(
      material.accentColor,
      customLogo,
      Math.min(768, resolution)
    );
    opalMap = opal.opalMap;
    opalNormalMap = opal.opalNormalMap;
  }

  // Always generate lightweight 256px lanyard weave so Hang Physics works on every preset!
  const lanStyle =
    presetId === 'm22'
      ? 'leather'
      : presetId === 'esco'
        ? 'esco-nylon'
        : 'nylon';
  const lanColor =
    presetId === 'beyond' || presetId === 'esco'
      ? material.accentColor
      : presetId === 'prism'
        ? '#14171f'
        : '#1a1c22';
  const lan = buildLanyardTextures(lanColor, lanStyle);
  lanyardMap = lan.lanyardMap;
  lanyardNormalMap = lan.lanyardNormalMap;

  return {
    frontMap,
    frontNormalMap,
    frontRoughnessMap,
    backMap,
    backNormalMap,
    backRoughnessMap,
    coinMap,
    coinNormalMap,
    opalMap,
    opalNormalMap,
    lanyardMap,
    lanyardNormalMap,
    hasFrontAlpha,
    hasBackAlpha,
    dispose: () => {
      frontMap.dispose();
      frontNormalMap.dispose();
      frontRoughnessMap.dispose();
      backMap.dispose();
      backNormalMap.dispose();
      backRoughnessMap.dispose();
      coinMap?.dispose();
      coinNormalMap?.dispose();
      opalMap?.dispose();
      opalNormalMap?.dispose();
      lanyardMap?.dispose();
      lanyardNormalMap?.dispose();
    },
  };
}
