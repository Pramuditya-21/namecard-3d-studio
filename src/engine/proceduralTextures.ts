import * as THREE from 'three';
import { CardData, CardFinish, MaterialConfig, PresetId } from '../types/card';

export interface Ps2ArtworkImages {
  frontSticker?: CanvasImageSource | null;
  backSticker?: HTMLImageElement | null;
  topLogo?: HTMLImageElement | null;
  middleLogo?: HTMLImageElement | null;
  bottomLogo?: HTMLImageElement | null;
  backLogo?: HTMLImageElement | null;
}

export interface CustomArtworkImages {
  logo: HTMLImageElement | null;
  front: HTMLImageElement | null;
  back: HTMLImageElement | null;
  ps2?: Ps2ArtworkImages;
}

export interface GeneratedCardTextures {
  frontMap: THREE.CanvasTexture;
  frontNormalMap: THREE.CanvasTexture;
  frontRoughnessMap: THREE.CanvasTexture;
  frontMetalnessMap?: THREE.CanvasTexture;
  backMap: THREE.CanvasTexture;
  backNormalMap: THREE.CanvasTexture;
  backRoughnessMap: THREE.CanvasTexture;
  backMetalnessMap?: THREE.CanvasTexture;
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

  if (finish === 'machined-chrome') {
    // Raw CNC-milled / cast spun chrome-silver finish (directly modeled on p-p metal inspo!)
    const cx = w * 0.5;
    const cy = h * 0.48;
    const maxR = Math.hypot(w, h) * 0.72;

    // 1. Subtle radial CNC lathe / face-milling swirl arcs
    for (let i = 0; i < 680; i++) {
      const r = 18 + rand() * maxR;
      const startAng = rand() * Math.PI * 2;
      const arcSpan = 0.4 + rand() * 2.4;
      const bright = rand() > 0.48;
      const alpha = 0.012 + rand() * 0.024;

      albedoCtx.strokeStyle = bright
        ? `rgba(255,255,255,${alpha})`
        : `rgba(38,44,54,${alpha * 0.85})`;
      albedoCtx.lineWidth = 0.6 + rand() * 1.1;
      albedoCtx.beginPath();
      albedoCtx.arc(cx + (rand() - 0.5) * 40, cy + (rand() - 0.5) * 40, r, startAng, startAng + arcSpan);
      albedoCtx.stroke();

      heightCtx.strokeStyle = bright
        ? `rgba(135,135,135,${alpha * 2.2})`
        : `rgba(121,121,121,${alpha * 2.2})`;
      heightCtx.lineWidth = 0.9;
      heightCtx.beginPath();
      heightCtx.arc(cx, cy, r, startAng, startAng + arcSpan);
      heightCtx.stroke();

      const rShift = bright ? Math.max(14, rVal - 26) : Math.min(220, rVal + 24);
      roughCtx.strokeStyle = `rgba(${rShift},${rShift},${rShift},${alpha * 4.2})`;
      roughCtx.lineWidth = 1.3;
      roughCtx.beginPath();
      roughCtx.arc(cx, cy, r, startAng, startAng + arcSpan);
      roughCtx.stroke();
    }

    // 2. Organic cast-metal micro-grain / subtle forged mottling
    for (let i = 0; i < 4200; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const sz = 1.2 + rand() * 3.0;
      const hi = rand() > 0.5;
      albedoCtx.fillStyle = hi ? 'rgba(255,255,255,0.018)' : 'rgba(20,25,35,0.022)';
      albedoCtx.fillRect(x, y, sz, sz);

      heightCtx.fillStyle = hi ? 'rgba(134,134,134,0.22)' : 'rgba(122,122,122,0.22)';
      heightCtx.fillRect(x, y, sz, sz);
    }

    // 3. Organic multi-angle fine machining scratches & scuffs (gives authentic tactile raw chrome!)
    for (let i = 0; i < 165; i++) {
      const x1 = rand() * w;
      const y1 = rand() * h;
      const ang = rand() * Math.PI * 2;
      const len = 16 + rand() * 145;
      const x2 = x1 + Math.cos(ang) * len;
      const y2 = y1 + Math.sin(ang) * len;
      const deep = rand() > 0.78;

      albedoCtx.strokeStyle = deep
        ? `rgba(255,255,255,${0.08 + rand() * 0.08})`
        : `rgba(18,22,30,${0.035 + rand() * 0.045})`;
      albedoCtx.lineWidth = deep ? 1.0 : 0.55;
      albedoCtx.beginPath();
      albedoCtx.moveTo(x1, y1);
      albedoCtx.lineTo(x2, y2);
      albedoCtx.stroke();

      heightCtx.strokeStyle = deep
        ? `rgba(112,112,112,${0.24 + rand() * 0.16})`
        : `rgba(121,121,121,${0.14 + rand() * 0.12})`;
      heightCtx.lineWidth = deep ? 1.15 : 0.65;
      heightCtx.beginPath();
      heightCtx.moveTo(x1, y1);
      heightCtx.lineTo(x2, y2);
      heightCtx.stroke();

      const sR = deep ? Math.min(230, rVal + 42) : Math.max(12, rVal - 26);
      roughCtx.strokeStyle = `rgba(${sR},${sR},${sR},0.34)`;
      roughCtx.lineWidth = 1.3;
      roughCtx.beginPath();
      roughCtx.moveTo(x1, y1);
      roughCtx.lineTo(x2, y2);
      roughCtx.stroke();
    }

    // 4. Subtle metallic specular blotches (like hand-polished cast silver!)
    for (let i = 0; i < 28; i++) {
      const px = rand() * w;
      const py = rand() * h;
      const rad = 45 + rand() * 150;
      const hi = rand() > 0.45;
      const g = roughCtx.createRadialGradient(px, py, 4, px, py, rad);
      const val = hi ? Math.max(14, rVal - 30) : Math.min(220, rVal + 38);
      g.addColorStop(0, `rgba(${val},${val},${val},0.32)`);
      g.addColorStop(1, `rgba(${val},${val},${val},0)`);
      roughCtx.fillStyle = g;
      roughCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }
  } else if (finish === 'brushed-metal') {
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
 * Draws text with Image 2's iconic gleaming-chrome raised bevel shoulder + deep glossy dark cavity!
 */
function drawChromeCavityText(
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  options: {
    font: string;
    align?: CanvasTextAlign;
    baseline?: CanvasTextBaseline;
    cavityColor: string;
    rimWidth?: number;
    bevelBlur?: number;
    cavityRough?: number;
  }
) {
  const {
    font,
    align = 'center',
    baseline = 'middle',
    cavityColor,
    rimWidth = 4.5,
    bevelBlur = 3.2,
    cavityRough = 28,
  } = options;

  // 1. Raised bright chrome shoulder rim around cavity in heightmap
  heightCtx.save();
  heightCtx.font = font;
  heightCtx.textAlign = align;
  heightCtx.textBaseline = baseline;
  heightCtx.strokeStyle = 'rgb(205,205,205)';
  heightCtx.lineWidth = rimWidth * 1.5;
  heightCtx.lineJoin = 'round';
  heightCtx.filter = `blur(${bevelBlur}px)`;
  heightCtx.strokeText(text, x, y);

  // 2. Deep carved cavity center
  heightCtx.filter = `blur(${Math.max(1, bevelBlur * 0.45)}px)`;
  heightCtx.fillStyle = 'rgb(22,22,22)';
  heightCtx.fillText(text, x, y);
  heightCtx.filter = 'none';
  heightCtx.fillStyle = 'rgb(16,16,16)';
  heightCtx.fillText(text, x, y);
  heightCtx.restore();

  // 3. Albedo: crisp bright chamfer glint + deep dark glossy cavity fill
  albedoCtx.save();
  albedoCtx.font = font;
  albedoCtx.textAlign = align;
  albedoCtx.textBaseline = baseline;
  albedoCtx.lineJoin = 'round';
  albedoCtx.strokeStyle = 'rgba(255,255,255,0.42)';
  albedoCtx.lineWidth = Math.max(1.5, rimWidth * 0.65);
  albedoCtx.strokeText(text, x, y);
  albedoCtx.fillStyle = cavityColor;
  albedoCtx.fillText(text, x, y);
  albedoCtx.restore();

  // 4. Roughness: liquid-gloss inside the carved cavity
  roughCtx.save();
  roughCtx.font = font;
  roughCtx.textAlign = align;
  roughCtx.textBaseline = baseline;
  roughCtx.fillStyle = `rgb(${cavityRough},${cavityRough},${cavityRough})`;
  roughCtx.fillText(text, x, y);
  roughCtx.restore();
}

/**
 * Draws an uploaded SVG/PNG logo carved into machined chrome metal (gleaming rim + glossy dark cavity),
 * or preserves full color if `preserveColor` is true (e.g. for sticker logos).
 */
function drawPs2LogoSlotImage(
  img: HTMLImageElement,
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  maxW: number,
  maxH: number,
  cavityColor: string,
  preserveColor = false
) {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const dw = img.width * ratio;
  const dh = img.height * ratio;
  const dx = cx - dw / 2;
  const dy = cy - dh / 2;

  const pad = 16;
  const [mask, mCtx] = createCanvas(Math.ceil(dw + pad * 2), Math.ceil(dh + pad * 2));
  mCtx.drawImage(img, pad, pad, dw, dh);

  // Build raised chrome halo & deep sunken cavity silhouette from image alpha/shape
  const [halo, haCtx] = createCanvas(mask.width, mask.height);
  haCtx.drawImage(mask, 0, 0);
  haCtx.globalCompositeOperation = 'source-in';
  haCtx.fillStyle = 'rgb(208,208,208)';
  haCtx.fillRect(0, 0, halo.width, halo.height);

  const [core, coCtx] = createCanvas(mask.width, mask.height);
  coCtx.drawImage(mask, 0, 0);
  coCtx.globalCompositeOperation = 'source-in';
  coCtx.fillStyle = 'rgb(18,18,18)';
  coCtx.fillRect(0, 0, core.width, core.height);

  heightCtx.save();
  heightCtx.filter = 'blur(4.5px)';
  heightCtx.drawImage(halo, dx - pad, dy - pad);
  heightCtx.filter = 'blur(1.8px)';
  heightCtx.drawImage(core, dx - pad, dy - pad);
  heightCtx.filter = 'none';
  heightCtx.drawImage(core, dx - pad, dy - pad);
  heightCtx.restore();

  if (preserveColor) {
    albedoCtx.drawImage(img, dx, dy, dw, dh);
  } else {
    const [tinted, tiCtx] = createCanvas(mask.width, mask.height);
    tiCtx.drawImage(mask, 0, 0);
    tiCtx.globalCompositeOperation = 'source-in';
    tiCtx.fillStyle = cavityColor;
    tiCtx.fillRect(0, 0, tinted.width, tinted.height);

    // Subtle bright rim outline behind dark cavity fill
    albedoCtx.save();
    albedoCtx.filter = 'blur(1.5px)';
    albedoCtx.globalAlpha = 0.55;
    albedoCtx.drawImage(halo, dx - pad, dy - pad);
    albedoCtx.filter = 'none';
    albedoCtx.globalAlpha = 1;
    albedoCtx.drawImage(tinted, dx - pad, dy - pad);
    albedoCtx.restore();
  }

  roughCtx.save();
  roughCtx.globalAlpha = 0.8;
  roughCtx.drawImage(core, dx - pad, dy - pad);
  roughCtx.restore();
}

/**
 * Draws a crisp procedural geometric PS-style vector emblem into the top-left slot when no custom SVG is uploaded.
 */
function drawDefaultPsEmblem(
  albedoCtx: CanvasRenderingContext2D,
  heightCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string
) {
  const traceEmblem = (ctx: CanvasRenderingContext2D) => {
    ctx.save();
    ctx.translate(cx, cy);
    const u = size / 100;
    // Vertical P stem + angled top loop (classic isometric PS silhouette)
    ctx.beginPath();
    ctx.moveTo(-10 * u, 36 * u);
    ctx.lineTo(-10 * u, -42 * u);
    ctx.lineTo(14 * u, -34 * u);
    ctx.bezierCurveTo(32 * u, -28 * u, 32 * u, 4 * u, 12 * u, 4 * u);
    ctx.lineTo(4 * u, 2 * u);
    ctx.lineTo(4 * u, -21 * u);
    ctx.lineTo(10 * u, -19 * u);
    ctx.bezierCurveTo(18 * u, -16 * u, 18 * u, -4 * u, 10 * u, -4 * u);
    ctx.lineTo(4 * u, -6 * u);
    ctx.lineTo(4 * u, 40 * u);
    ctx.closePath();

    // Left S-wave wing extending behind P stem
    ctx.moveTo(-14 * u, 4 * u);
    ctx.lineTo(-42 * u, 14 * u);
    ctx.bezierCurveTo(-52 * u, 18 * u, -48 * u, 31 * u, -32 * u, 32 * u);
    ctx.lineTo(-14 * u, 27 * u);
    ctx.lineTo(-14 * u, 19 * u);
    ctx.lineTo(-27 * u, 23 * u);
    ctx.bezierCurveTo(-34 * u, 24 * u, -35 * u, 19 * u, -29 * u, 17 * u);
    ctx.lineTo(-14 * u, 12 * u);
    ctx.closePath();

    // Right S-wave wing curving forward
    ctx.moveTo(8 * u, 10 * u);
    ctx.lineTo(36 * u, 4 * u);
    ctx.bezierCurveTo(52 * u, 1 * u, 54 * u, 16 * u, 37 * u, 23 * u);
    ctx.lineTo(8 * u, 34 * u);
    ctx.lineTo(8 * u, 25 * u);
    ctx.lineTo(29 * u, 17 * u);
    ctx.bezierCurveTo(36 * u, 14 * u, 35 * u, 10 * u, 27 * u, 12 * u);
    ctx.lineTo(8 * u, 18 * u);
    ctx.closePath();
    ctx.restore();
  };

  heightCtx.save();
  traceEmblem(heightCtx);
  heightCtx.strokeStyle = 'rgb(208,208,208)';
  heightCtx.lineWidth = Math.max(3, size * 0.06);
  heightCtx.filter = 'blur(3px)';
  heightCtx.stroke();
  heightCtx.filter = 'blur(1.2px)';
  heightCtx.fillStyle = 'rgb(20,20,20)';
  heightCtx.fill();
  heightCtx.filter = 'none';
  heightCtx.fill();
  heightCtx.restore();

  albedoCtx.save();
  traceEmblem(albedoCtx);
  albedoCtx.strokeStyle = 'rgba(255,255,255,0.45)';
  albedoCtx.lineWidth = Math.max(1.5, size * 0.025);
  albedoCtx.stroke();
  albedoCtx.fillStyle = color;
  albedoCtx.fill();
  albedoCtx.restore();

  roughCtx.save();
  traceEmblem(roughCtx);
  roughCtx.fillStyle = 'rgb(26,26,26)';
  roughCtx.fill();
  roughCtx.restore();
}

/**
 * Draws an uploaded sticker image or captured video/GIF frame canvas cover-fitted cleanly inside a rounded bay.
 */
function drawStickerImageInBay(
  img: CanvasImageSource,
  albedoCtx: CanvasRenderingContext2D,
  roughCtx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  glossy: boolean
) {
  const srcW =
    img instanceof HTMLImageElement
      ? img.naturalWidth || img.width
      : img instanceof HTMLCanvasElement
        ? img.width
        : w;
  const srcH =
    img instanceof HTMLImageElement
      ? img.naturalHeight || img.height
      : img instanceof HTMLCanvasElement
        ? img.height
        : h;
  const scale = Math.max(w / Math.max(1, srcW), h / Math.max(1, srcH));
  const dw = srcW * scale;
  const dh = srcH * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;

  albedoCtx.save();
  albedoCtx.beginPath();
  albedoCtx.roundRect(x, y, w, h, radius);
  albedoCtx.clip();
  albedoCtx.drawImage(img, dx, dy, dw, dh);
  albedoCtx.restore();

  roughCtx.save();
  roughCtx.beginPath();
  roughCtx.roundRect(x, y, w, h, radius);
  roughCtx.clip();
  roughCtx.fillStyle = glossy ? 'rgb(44,44,44)' : 'rgb(168,168,168)';
  roughCtx.fillRect(x, y, w, h);
  roughCtx.restore();
}

/**
 * Main procedural PBR texture studio generator for all 9 presets + custom Figma artwork!
 */
export function generateCardTextures(
  presetId: PresetId,
  data: CardData,
  material: MaterialConfig,
  artwork: CustomArtworkImages,
  resolution = 1024
): GeneratedCardTextures {
  const isPs2 = presetId === 'ps2';
  const isVertical =
    presetId === 'beyond' ||
    presetId === 'm22' ||
    presetId === 'prism' ||
    presetId === 'esco';
  const isSquare = presetId === 'kairos';
  const isTin = presetId === 'a24';

  const w = isPs2
    ? Math.round(resolution * 0.75)
    : isVertical
      ? Math.round(resolution * 0.68)
      : resolution;
  const h =
    isPs2 || isVertical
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
  // PRESET 0: PS2 MEMORY CARD — Cast/CNC Machined Chrome Cartridge (Image 1 + Image 2)
  // =========================================================================
  if (presetId === 'ps2') {
    const sp = w / 768; // PS2 3:4 reference scale (768x1024 at 1K)
    const ps2 = data.ps2;
    const ps2Img = artwork.ps2;

    paintBrushedMetalBase(
      fACtx,
      fHCtx,
      fRCtx,
      w,
      h,
      material.baseColor || '#dde3ea',
      material.roughness,
      material.finish,
      902
    );

    const isDarkBase = new THREE.Color(material.baseColor).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
    const primaryInk = isDarkBase ? '#e4e4e7' : material.textColor || '#0c0e13';
    const accentInk = material.accentColor || '#1f5eff';

    if (!artwork.front) {
      // 1. Top recessed triangle insertion arrow + 2 tiny corner mold dimples
      const triY = h * 0.032;
      const triW = w * 0.14;
      const triH = h * 0.025;
      fHCtx.save();
      fHCtx.fillStyle = 'rgb(28,28,28)';
      fHCtx.filter = 'blur(2.5px)';
      fHCtx.beginPath();
      fHCtx.moveTo(w * 0.5, triY);
      fHCtx.lineTo(w * 0.5 + triW, triY + triH);
      fHCtx.lineTo(w * 0.5 - triW, triY + triH);
      fHCtx.closePath();
      fHCtx.fill();
      fHCtx.filter = 'none';
      fHCtx.fill();
      fHCtx.restore();

      fACtx.save();
      fACtx.fillStyle = 'rgba(10,12,16,0.52)';
      fACtx.beginPath();
      fACtx.moveTo(w * 0.5, triY);
      fACtx.lineTo(w * 0.5 + triW, triY + triH);
      fACtx.lineTo(w * 0.5 - triW, triY + triH);
      fACtx.closePath();
      fACtx.fill();
      fACtx.restore();

      // Flanking top circular recessed dimples
      [w * 0.082, w * 0.918].forEach((dx) => {
        const dy = h * 0.068;
        const dr = 12 * sp;
        fHCtx.save();
        fHCtx.fillStyle = 'rgb(34,34,34)';
        fHCtx.filter = 'blur(2.5px)';
        fHCtx.beginPath();
        fHCtx.arc(dx, dy, dr, 0, Math.PI * 2);
        fHCtx.fill();
        fHCtx.restore();

        fACtx.save();
        fACtx.fillStyle = 'rgba(0,0,0,0.22)';
        fACtx.beginPath();
        fACtx.arc(dx, dy, dr * 0.9, 0, Math.PI * 2);
        fACtx.fill();
        fACtx.restore();
      });

      // 2 & 3. Top Header Row: Either Live Availability Status Lamp OR Classic PS Logo + Title
      const headerY = h * 0.142;
      const isAvail = ps2.availabilityStatus !== 'unavailable';
      const ledColorHex = isAvail ? '#22ff66' : '#ff2945';

      if (ps2.showFrontStatusLamp) {
        // Recessed machined LED socket ring + subtle colored light spill halo on the chrome shell!
        const ledX = w * 0.195;
        const sockR = 24 * sp;

        fHCtx.save();
        fHCtx.strokeStyle = 'rgb(212,212,212)';
        fHCtx.lineWidth = 7 * sp;
        fHCtx.filter = 'blur(2.5px)';
        fHCtx.beginPath();
        fHCtx.arc(ledX, headerY, sockR + 4 * sp, 0, Math.PI * 2);
        fHCtx.stroke();
        fHCtx.fillStyle = 'rgb(22,22,22)';
        fHCtx.filter = 'none';
        fHCtx.beginPath();
        fHCtx.arc(ledX, headerY, sockR, 0, Math.PI * 2);
        fHCtx.fill();
        fHCtx.restore();

        // Ambient colored glow spill onto surrounding chrome
        const spill = fACtx.createRadialGradient(ledX, headerY, sockR * 0.4, ledX, headerY, sockR * 3.4);
        spill.addColorStop(0, isAvail ? 'rgba(34,255,102,0.55)' : 'rgba(255,41,69,0.55)');
        spill.addColorStop(0.42, isAvail ? 'rgba(34,255,102,0.16)' : 'rgba(255,41,69,0.16)');
        spill.addColorStop(1, 'rgba(0,0,0,0)');
        fACtx.save();
        fACtx.fillStyle = spill;
        fACtx.fillRect(ledX - sockR * 3.5, headerY - sockR * 3.5, sockR * 7, sockR * 7);
        fACtx.restore();

        // Carved status label right next to the glowing LED lamp
        const statusText = (
          isAvail ? ps2.availableLabel || 'AVAILABLE' : ps2.unavailableLabel || 'NOT AVAILABLE'
        )
          .trim()
          .toUpperCase();
        const maxStatusW = w * 0.62;
        const stSz = Math.min(50, Math.max(26, (maxStatusW / Math.max(7, statusText.length)) * 1.48));
        drawChromeCavityText(fACtx, fHCtx, fRCtx, statusText, w * 0.275, headerY + 2 * sp, {
          font: `700 ${Math.round(stSz * sp)}px "Space Grotesk", "Inter", sans-serif`,
          align: 'left',
          cavityColor: primaryInk,
          rimWidth: 3.6 * sp,
          bevelBlur: 2.6 * sp,
        });
      } else {
        if (ps2.showTopLogo) {
          if (ps2Img?.topLogo) {
            drawPs2LogoSlotImage(
              ps2Img.topLogo,
              fACtx,
              fHCtx,
              fRCtx,
              w * 0.2,
              headerY,
              w * 0.24,
              h * 0.095,
              primaryInk,
              false
            );
          } else {
            drawDefaultPsEmblem(
              fACtx,
              fHCtx,
              fRCtx,
              w * 0.2,
              headerY,
              116 * sp,
              isDarkBase ? accentInk : primaryInk
            );
          }
        }

        const titleStr = (ps2.headerTitle || '').trim();
        if (titleStr) {
          const titleX = ps2.showTopLogo ? w * 0.62 : w * 0.5;
          const maxTitleW = ps2.showTopLogo ? w * 0.56 : w * 0.84;
          const baseSz = Math.min(
            54,
            Math.max(26, (maxTitleW / Math.max(6, titleStr.length)) * 1.48)
          );
          drawChromeCavityText(fACtx, fHCtx, fRCtx, titleStr, titleX, headerY + 4 * sp, {
            font: `700 ${Math.round(baseSz * sp)}px "Space Grotesk", "Inter", sans-serif`,
            align: 'center',
            cavityColor: isDarkBase ? accentInk : primaryInk,
            rimWidth: 3.6 * sp,
            bevelBlur: 2.8 * sp,
          });
        }
      }
      void ledColorHex;

      // 4. Hero Capacity Headline (`8MB` — styles leading digits oversized like authentic PS2!)
      const capStr = (ps2.capacity || '').trim();
      const capY = h * 0.278;
      if (capStr) {
        const splitMatch = capStr.match(/^([0-9.]+)\s*([A-Za-z]+)$/);
        if (splitMatch) {
          const numPart = splitMatch[1];
          const unitPart = splitMatch[2];
          const numFont = `700 ${Math.round(132 * sp)}px "Space Grotesk", "Inter", sans-serif`;
          const unitFont = `700 ${Math.round(52 * sp)}px "Space Grotesk", "Inter", sans-serif`;
          fACtx.save();
          fACtx.font = numFont;
          const numW = fACtx.measureText(numPart).width;
          fACtx.font = unitFont;
          const unitW = fACtx.measureText(unitPart).width;
          fACtx.restore();

          const totalW = numW + unitW + 8 * sp;
          const startX = w * 0.5 - totalW * 0.5;

          drawChromeCavityText(fACtx, fHCtx, fRCtx, numPart, startX, capY, {
            font: numFont,
            align: 'left',
            cavityColor: primaryInk,
            rimWidth: 5.5 * sp,
            bevelBlur: 3.6 * sp,
          });
          drawChromeCavityText(
            fACtx,
            fHCtx,
            fRCtx,
            unitPart,
            startX + numW + 8 * sp,
            capY + 26 * sp,
            {
              font: unitFont,
              align: 'left',
              cavityColor: primaryInk,
              rimWidth: 3.6 * sp,
              bevelBlur: 2.6 * sp,
            }
          );
        } else {
          const capSz = Math.min(112, Math.max(44, (580 / Math.max(3, capStr.length)) * 1.2));
          drawChromeCavityText(fACtx, fHCtx, fRCtx, capStr, w * 0.5, capY, {
            font: `700 ${Math.round(capSz * sp)}px "Space Grotesk", "Inter", sans-serif`,
            cavityColor: primaryInk,
            rimWidth: 5 * sp,
            bevelBlur: 3.4 * sp,
          });
        }
      }

      // 5. Subtitle (`MEMORY CARD`)
      const subStr = (ps2.subtitle || '').trim();
      if (subStr) {
        const subSz = Math.min(40, Math.max(20, (560 / Math.max(8, subStr.length)) * 1.15));
        drawChromeCavityText(fACtx, fHCtx, fRCtx, subStr.toUpperCase(), w * 0.5, h * 0.378, {
          font: `700 ${Math.round(subSz * sp)}px "Space Grotesk", "Inter", sans-serif`,
          cavityColor: primaryInk,
          rimWidth: 3.2 * sp,
          bevelBlur: 2.4 * sp,
        });
      }

      // 6. Middle Badge Logo Slot (`MAGICGATE` or custom uploaded SVG/PNG, or hidden!)
      const midY = h * 0.445;
      if (ps2.showMiddleLogo) {
        if (ps2Img?.middleLogo) {
          drawPs2LogoSlotImage(
            ps2Img.middleLogo,
            fACtx,
            fHCtx,
            fRCtx,
            w * 0.5,
            midY,
            w * 0.48,
            h * 0.055,
            primaryInk,
            false
          );
        } else {
          drawChromeCavityText(fACtx, fHCtx, fRCtx, 'MAGICGATE', w * 0.5, midY, {
            font: `800 ${Math.round(30 * sp)}px "Syne", "Space Grotesk", sans-serif`,
            cavityColor: primaryInk,
            rimWidth: 2.8 * sp,
            bevelBlur: 2.0 * sp,
          });
        }
      }

      // 7. EXACT 2:1 FRONT RECESSED STICKER BAY (0.86*w × 0.3225*h => exact 2.00:1 ratio!)
      const stX = w * 0.07;
      const stW = w * 0.86;
      const stH = stW * 0.5; // EXACT 2:1
      const stY = h * 0.502;
      const stR = 14 * sp;

      // Machined recessed groove outline in heightmap
      fHCtx.save();
      fHCtx.strokeStyle = 'rgb(212,212,212)';
      fHCtx.lineWidth = 7 * sp;
      fHCtx.filter = 'blur(3px)';
      fHCtx.beginPath();
      fHCtx.roundRect(stX - 3 * sp, stY - 3 * sp, stW + 6 * sp, stH + 6 * sp, stR + 2 * sp);
      fHCtx.stroke();
      fHCtx.fillStyle = 'rgb(96,96,96)';
      fHCtx.filter = 'none';
      fHCtx.beginPath();
      fHCtx.roundRect(stX, stY, stW, stH, stR);
      fHCtx.fill();
      fHCtx.restore();

      if (ps2Img?.frontSticker) {
        drawStickerImageInBay(
          ps2Img.frontSticker,
          fACtx,
          fRCtx,
          stX,
          stY,
          stW,
          stH,
          stR,
          ps2.stickerGlossy
        );
      } else {
        // Default sleek recessed dark-graphite satin sticker panel (contrasts dramatically against chrome!)
        fACtx.save();
        fACtx.beginPath();
        fACtx.roundRect(stX, stY, stW, stH, stR);
        fACtx.clip();
        const sg = fACtx.createLinearGradient(stX, stY, stX + stW, stY + stH);
        sg.addColorStop(0, '#17191e');
        sg.addColorStop(0.5, '#111317');
        sg.addColorStop(1, '#1a1d24');
        fACtx.fillStyle = sg;
        fACtx.fillRect(stX, stY, stW, stH);

        // Subtle fine matte vinyl grain inside sticker bay
        const sRand = mulberry32(802);
        for (let i = 0; i < 1600; i++) {
          fACtx.fillStyle = sRand() > 0.5 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.04)';
          fACtx.fillRect(stX + sRand() * stW, stY + sRand() * stH, 2.5, 2.5);
        }

        // Optional custom front sticker text caption if user typed one
        if (ps2.frontStickerCaption.trim()) {
          fACtx.fillStyle = '#f4f4f5';
          fACtx.font = `600 ${Math.round(34 * sp)}px "Space Grotesk", "Inter", sans-serif`;
          fACtx.textAlign = 'center';
          fACtx.textBaseline = 'middle';
          fACtx.fillText(
            ps2.frontStickerCaption.trim(),
            stX + stW * 0.5,
            stY + stH * 0.5
          );
        }
        fACtx.restore();

        fRCtx.save();
        fRCtx.fillStyle = ps2.stickerGlossy ? 'rgb(96,96,96)' : 'rgb(185,185,185)';
        fRCtx.beginPath();
        fRCtx.roundRect(stX, stY, stW, stH, stR);
        fRCtx.fill();
        fRCtx.restore();
      }

      // 8. Bottom Center Logo Slot (`SONY` or custom SVG/PNG or custom text, or hidden!)
      const botY = h * 0.908;
      const botScale = Math.max(0.35, Math.min(2.4, ps2.bottomLogoScale ?? 1));
      if (ps2.showBottomLogo) {
        if (ps2Img?.bottomLogo) {
          drawPs2LogoSlotImage(
            ps2Img.bottomLogo,
            fACtx,
            fHCtx,
            fRCtx,
            w * 0.5,
            botY,
            w * 0.44 * botScale,
            h * 0.072 * botScale,
            primaryInk,
            false
          );
        } else {
          const bWord = (ps2.bottomText || 'SONY').trim();
          if (bWord) {
            const bSz =
              Math.min(54, Math.max(24, (440 / Math.max(4, bWord.length)) * 1.1)) * botScale;
            drawChromeCavityText(fACtx, fHCtx, fRCtx, bWord.toUpperCase(), w * 0.5, botY, {
              font: `800 ${Math.round(bSz * sp)}px Georgia, "Times New Roman", serif`,
              cavityColor: primaryInk,
              rimWidth: 4.0 * sp * Math.sqrt(botScale),
              bevelBlur: 3.0 * sp,
            });
          }
        }
      }
    }

    // ==================== PS2 BACK FACE ====================
    paintBrushedMetalBase(
      bACtx,
      bHCtx,
      bRCtx,
      w,
      h,
      material.baseColor || '#dde3ea',
      material.roughness + 0.02,
      material.finish,
      912
    );

    if (!artwork.back) {
      // 1. Upper recessed spec panel (Image 1 back top box)
      const upX = w * 0.085;
      const upY = h * 0.195;
      const upW = w * 0.83;
      const upH = h * 0.225;

      bHCtx.save();
      bHCtx.strokeStyle = 'rgb(206,206,206)';
      bHCtx.lineWidth = 6 * sp;
      bHCtx.filter = 'blur(2.5px)';
      bHCtx.beginPath();
      bHCtx.roundRect(upX, upY, upW, upH, 12 * sp);
      bHCtx.stroke();
      bHCtx.fillStyle = 'rgb(106,106,106)';
      bHCtx.filter = 'none';
      bHCtx.fill();
      bHCtx.restore();

      bACtx.save();
      bACtx.strokeStyle = 'rgba(0,0,0,0.22)';
      bACtx.lineWidth = 2.2 * sp;
      bACtx.beginPath();
      bACtx.roundRect(upX, upY, upW, upH, 12 * sp);
      bACtx.stroke();
      bACtx.restore();

      // Engraved editable specs inside upper back box
      const specX = upX + 34 * sp;
      if (ps2.backHeading.trim()) {
        drawChromeCavityText(
          bACtx,
          bHCtx,
          bRCtx,
          ps2.backHeading.trim().toUpperCase(),
          specX,
          upY + upH * 0.24,
          {
            font: `700 ${Math.round(36 * sp)}px "Space Grotesk", "Inter", sans-serif`,
            align: 'left',
            cavityColor: primaryInk,
            rimWidth: 2.8 * sp,
            bevelBlur: 2.0 * sp,
          }
        );
      }

      if (ps2.backCompany.trim()) {
        const compFont = `600 ${Math.round(28 * sp)}px "Inter", sans-serif`;
        const words = ps2.backCompany.trim().split(/\s+/);
        const mid = Math.ceil(words.length / 2);
        const l1 = words.slice(0, mid).join(' ');
        const l2 = words.slice(mid).join(' ');
        drawChromeCavityText(bACtx, bHCtx, bRCtx, l1, specX, upY + upH * 0.5, {
          font: compFont,
          align: 'left',
          cavityColor: primaryInk,
          rimWidth: 2.2 * sp,
          bevelBlur: 1.6 * sp,
        });
        if (l2) {
          drawChromeCavityText(bACtx, bHCtx, bRCtx, l2, specX, upY + upH * 0.67, {
            font: compFont,
            align: 'left',
            cavityColor: primaryInk,
            rimWidth: 2.2 * sp,
            bevelBlur: 1.6 * sp,
          });
        }
      }

      if (ps2.backModel.trim()) {
        drawChromeCavityText(
          bACtx,
          bHCtx,
          bRCtx,
          ps2.backModel.trim().toUpperCase(),
          specX,
          upY + upH * 0.85,
          {
            font: `600 ${Math.round(22 * sp)}px "JetBrains Mono", monospace`,
            align: 'left',
            cavityColor: primaryInk,
            rimWidth: 2.0 * sp,
            bevelBlur: 1.4 * sp,
          }
        );
      }

      // 2. Center small circular mold dimple
      bHCtx.save();
      bHCtx.fillStyle = 'rgb(30,30,30)';
      bHCtx.filter = 'blur(2.5px)';
      bHCtx.beginPath();
      bHCtx.arc(w * 0.5, h * 0.46, 15 * sp, 0, Math.PI * 2);
      bHCtx.fill();
      bHCtx.restore();

      bACtx.save();
      bACtx.fillStyle = 'rgba(0,0,0,0.28)';
      bACtx.beginPath();
      bACtx.arc(w * 0.5, h * 0.46, 14 * sp, 0, Math.PI * 2);
      bACtx.fill();
      bACtx.restore();

      // 3. EXACT 2:1 BACK RECESSED COMPLIANCE STICKER BAY
      const bsX = w * 0.07;
      const bsW = w * 0.86;
      const bsH = bsW * 0.5; // EXACT 2:1
      const bsY = h * 0.502;
      const bsR = 16 * sp;

      bHCtx.save();
      bHCtx.strokeStyle = 'rgb(208,208,208)';
      bHCtx.lineWidth = 6 * sp;
      bHCtx.filter = 'blur(2.5px)';
      bHCtx.beginPath();
      bHCtx.roundRect(bsX - 3 * sp, bsY - 3 * sp, bsW + 6 * sp, bsH + 6 * sp, bsR + 2 * sp);
      bHCtx.stroke();
      bHCtx.fillStyle = 'rgb(98,98,98)';
      bHCtx.filter = 'none';
      bHCtx.beginPath();
      bHCtx.roundRect(bsX, bsY, bsW, bsH, bsR);
      bHCtx.fill();
      bHCtx.restore();

      if (ps2Img?.backSticker) {
        drawStickerImageInBay(
          ps2Img.backSticker,
          bACtx,
          bRCtx,
          bsX,
          bsY,
          bsW,
          bsH,
          bsR,
          ps2.stickerGlossy
        );
      } else {
        // Authentic silver-graphite metallic FCC compliance sticker (Image 1 back)
        bACtx.save();
        bACtx.beginPath();
        bACtx.roundRect(bsX, bsY, bsW, bsH, bsR);
        bACtx.clip();

        const bg = bACtx.createLinearGradient(bsX, bsY, bsX + bsW, bsY + bsH);
        bg.addColorStop(0, '#363a42');
        bg.addColorStop(0.55, '#2b2e35');
        bg.addColorStop(1, '#434852');
        bACtx.fillStyle = bg;
        bACtx.fillRect(bsX, bsY, bsW, bsH);

        // Compliance body text
        bACtx.fillStyle = 'rgba(244,246,250,0.92)';
        bACtx.font = `500 ${Math.round(14.5 * sp)}px "Inter", sans-serif`;
        bACtx.textAlign = 'left';
        bACtx.textBaseline = 'top';
        drawWrappedText(
          bACtx,
          (ps2.backStickerCopy || '').toUpperCase(),
          bsX + 26 * sp,
          bsY + 22 * sp,
          bsW - 52 * sp,
          20 * sp,
          6
        );

        // Bottom-left date code (`06-02`)
        bACtx.font = `600 ${Math.round(19 * sp)}px "JetBrains Mono", monospace`;
        bACtx.fillStyle = 'rgba(244,246,250,0.88)';
        bACtx.fillText(ps2.backStickerDate || '', bsX + 26 * sp, bsY + bsH - 42 * sp);

        // Bottom-right: Either Live Availability Status Lamp OR Classic CE/N1158 Compliance Logos!
        if (ps2.showBackStatusLamp) {
          const isAvailBack = ps2.availabilityStatus !== 'unavailable';
          const statusStr = (
            isAvailBack
              ? ps2.availableLabel || 'AVAILABLE'
              : ps2.unavailableLabel || 'NOT AVAILABLE'
          )
            .trim()
            .toUpperCase();

          // Exact normalized lamp center matching 3D LED dome (`u = 0.455`, `cy = 0.766 * h`)
          const lampCx = w * 0.455;
          const lampCy = h * 0.766;

          // Subtle luminous colored halo painted onto dark metallic sticker around the 3D LED
          const glowR = 52 * sp;
          const glow = bACtx.createRadialGradient(lampCx, lampCy, 4 * sp, lampCx, lampCy, glowR);
          glow.addColorStop(
            0,
            isAvailBack ? 'rgba(34,255,102,0.68)' : 'rgba(255,41,69,0.68)'
          );
          glow.addColorStop(
            0.4,
            isAvailBack ? 'rgba(34,255,102,0.2)' : 'rgba(255,41,69,0.2)'
          );
          glow.addColorStop(1, 'rgba(0,0,0,0)');
          bACtx.fillStyle = glow;
          bACtx.fillRect(lampCx - glowR, lampCy - glowR, glowR * 2, glowR * 2);

          // Tiny crisp STATUS eyebrow above status label
          bACtx.textAlign = 'left';
          bACtx.textBaseline = 'middle';
          bACtx.fillStyle = isAvailBack ? 'rgba(134,239,172,0.85)' : 'rgba(252,165,165,0.85)';
          bACtx.font = `600 ${Math.round(13.5 * sp)}px "JetBrains Mono", monospace`;
          bACtx.fillText('STATUS', w * 0.505, lampCy - 28 * sp);

          // Main AVAILABLE / NOT AVAILABLE text right beside the glowing 3D lamp
          const maxLblW = w * 0.39;
          const lblSz = Math.min(31, Math.max(19, (maxLblW / Math.max(8, statusStr.length)) * 1.5));
          bACtx.fillStyle = '#f8fafc';
          bACtx.font = `700 ${Math.round(lblSz * sp)}px "Space Grotesk", "Inter", sans-serif`;
          bACtx.fillText(statusStr, w * 0.505, lampCy + 2 * sp);
        } else if (ps2.showBackLogos) {
          if (ps2Img?.backLogo) {
            drawPs2LogoSlotImage(
              ps2Img.backLogo,
              bACtx,
              bHCtx,
              bRCtx,
              bsX + bsW - 120 * sp,
              bsY + bsH - 64 * sp,
              190 * sp,
              96 * sp,
              '#f4f6fa',
              true
            );
          } else {
            bACtx.textAlign = 'right';
            bACtx.fillStyle = 'rgba(244,246,250,0.94)';
            bACtx.font = `700 ${Math.round(42 * sp)}px "Space Grotesk", sans-serif`;
            bACtx.fillText('CE', bsX + bsW - 28 * sp, bsY + bsH - 114 * sp);

            bACtx.font = `700 ${Math.round(44 * sp)}px "Space Grotesk", sans-serif`;
            bACtx.fillText(
              `✓ ${ps2.backStickerSerial || 'N1158'}`,
              bsX + bsW - 28 * sp,
              bsY + bsH - 60 * sp
            );
          }
        }
        bACtx.restore();

        bRCtx.save();
        bRCtx.fillStyle = ps2.stickerGlossy ? 'rgb(84,84,84)' : 'rgb(160,160,160)';
        bRCtx.beginPath();
        bRCtx.roundRect(bsX, bsY, bsW, bsH, bsR);
        bRCtx.fill();
        bRCtx.restore();
      }

      // 4. Bottom 5 horizontal machined grip grooves across back base (Image 1 back bottom!)
      for (let i = 0; i < 5; i++) {
        const gy = h * (0.865 + i * 0.0195);
        drawBeveledLine(bHCtx, bACtx, w * 0.08, gy, w * 0.92, gy, 5.5 * sp, 'deboss');
      }
    }
  }

  // =========================================================================
  // PRESET 1: QUANTUM — Brushed Titanium Front + Blind-Debossed Cotton Back
  // =========================================================================
  else if (presetId === 'quantum') {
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
  let frontMetalnessMap: THREE.CanvasTexture | undefined;
  let backMetalnessMap: THREE.CanvasTexture | undefined;

  // For PS2: keep metal shell 100% metallic while making 2:1 vinyl stickers crisp non-metallic dielectric!
  if (presetId === 'ps2') {
    const sp = w / 768;
    const [fmCanvas, fmCtx] = createCanvas(w, h);
    fmCtx.fillStyle = 'rgb(255,255,255)';
    fmCtx.fillRect(0, 0, w, h);
    const stX = w * 0.07;
    const stW = w * 0.86;
    const stH = stW * 0.5;
    const stY = h * 0.502;
    fmCtx.fillStyle = data.ps2.frontStickerUrl ? 'rgb(0,0,0)' : 'rgb(24,24,24)';
    fmCtx.beginPath();
    fmCtx.roundRect(stX, stY, stW, stH, 14 * sp);
    fmCtx.fill();
    frontMetalnessMap = makeTexture(fmCanvas, false);

    const [bmCanvas, bmCtx] = createCanvas(w, h);
    bmCtx.fillStyle = 'rgb(255,255,255)';
    bmCtx.fillRect(0, 0, w, h);
    bmCtx.fillStyle = data.ps2.backStickerUrl ? 'rgb(0,0,0)' : 'rgb(76,76,76)';
    bmCtx.beginPath();
    bmCtx.roundRect(stX, stY, stW, stH, 16 * sp);
    bmCtx.fill();
    backMetalnessMap = makeTexture(bmCanvas, false);
  }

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
    frontMetalnessMap,
    backMap,
    backNormalMap,
    backRoughnessMap,
    backMetalnessMap,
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
      frontMetalnessMap?.dispose();
      backMap.dispose();
      backNormalMap.dispose();
      backRoughnessMap.dispose();
      backMetalnessMap?.dispose();
      coinMap?.dispose();
      coinNormalMap?.dispose();
      opalMap?.dispose();
      opalNormalMap?.dispose();
      lanyardMap?.dispose();
      lanyardNormalMap?.dispose();
    },
  };
}
