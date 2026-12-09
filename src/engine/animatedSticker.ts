import * as THREE from 'three';

export type StickerMediaKind = 'image' | 'gif' | 'video';

interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  delayMs: number;
}

/**
 * Pure-JS minimal GIF89a LZW fallback decoder (used only if browser lacks native ImageDecoder,
 * e.g., older Safari/Firefox). Decodes animated frames + delays into crisp canvases.
 */
function decodeGifFallback(buffer: ArrayBuffer): DecodedGifFrame[] {
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 13 || bytes[0] !== 0x47 || bytes[1] !== 0x49 || bytes[2] !== 0x46) {
    return [];
  }

  let pos = 6;
  const screenW = bytes[pos] | (bytes[pos + 1] << 8);
  const screenH = bytes[pos + 2] | (bytes[pos + 3] << 8);
  const packed = bytes[pos + 4];
  pos += 7;

  let gct: Uint8Array | null = null;
  if (packed & 0x80) {
    const gctSize = 3 * (1 << ((packed & 0x07) + 1));
    gct = bytes.subarray(pos, pos + gctSize);
    pos += gctSize;
  }

  const compCanvas = document.createElement('canvas');
  compCanvas.width = Math.max(1, screenW);
  compCanvas.height = Math.max(1, screenH);
  const compCtx = compCanvas.getContext('2d')!;

  const frames: DecodedGifFrame[] = [];
  let delayMs = 100;
  let disposal = 0;
  let transparentIdx = -1;

  const readSubBlocks = (): Uint8Array => {
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (pos < bytes.length) {
      const len = bytes[pos++];
      if (len === 0) break;
      chunks.push(bytes.subarray(pos, pos + len));
      total += len;
      pos += len;
    }
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      out.set(c, off);
      off += c.length;
    }
    return out;
  };

  const lzwDecode = (minCodeSize: number, data: Uint8Array, pixelCount: number): Uint8Array => {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let codeMask = (1 << codeSize) - 1;
    let nextCode = eoiCode + 1;

    const prefix = new Int32Array(4096);
    const suffix = new Uint8Array(4096);
    const stack = new Uint8Array(4096);
    for (let i = 0; i < clearCode; i++) suffix[i] = i;

    const out = new Uint8Array(pixelCount);
    let outPos = 0;
    let bitBuf = 0;
    let bitCount = 0;
    let bytePos = 0;
    let oldCode = -1;
    let firstChar = 0;

    while (outPos < pixelCount) {
      while (bitCount < codeSize && bytePos < data.length) {
        bitBuf |= data[bytePos++] << bitCount;
        bitCount += 8;
      }
      if (bitCount < codeSize) break;
      const code = bitBuf & codeMask;
      bitBuf >>= codeSize;
      bitCount -= codeSize;

      if (code === clearCode) {
        codeSize = minCodeSize + 1;
        codeMask = (1 << codeSize) - 1;
        nextCode = eoiCode + 1;
        oldCode = -1;
        continue;
      }
      if (code === eoiCode) break;

      let c = code;
      let stackPtr = 0;
      if (c >= nextCode) {
        if (oldCode === -1) break;
        stack[stackPtr++] = firstChar;
        c = oldCode;
      }
      while (c >= clearCode && stackPtr < 4096) {
        stack[stackPtr++] = suffix[c];
        c = prefix[c];
      }
      firstChar = suffix[c];
      stack[stackPtr++] = firstChar;

      while (stackPtr > 0 && outPos < pixelCount) {
        out[outPos++] = stack[--stackPtr];
      }

      if (oldCode !== -1 && nextCode < 4096) {
        prefix[nextCode] = oldCode;
        suffix[nextCode] = firstChar;
        nextCode++;
        if (nextCode > codeMask && codeSize < 12) {
          codeSize++;
          codeMask = (1 << codeSize) - 1;
        }
      }
      oldCode = code;
    }
    return out;
  };

  while (pos < bytes.length) {
    const introducer = bytes[pos++];
    if (introducer === 0x3b) break; // Trailer
    if (introducer === 0x21) {
      const label = bytes[pos++];
      if (label === 0xf9 && pos + 5 < bytes.length) {
        const blockSize = bytes[pos++];
        const flags = bytes[pos];
        disposal = (flags >> 2) & 0x07;
        const hasTrans = (flags & 0x01) !== 0;
        const delayCs = bytes[pos + 1] | (bytes[pos + 2] << 8);
        delayMs = Math.max(20, delayCs * 10);
        transparentIdx = hasTrans ? bytes[pos + 3] : -1;
        pos += blockSize + 1;
      } else {
        readSubBlocks();
      }
    } else if (introducer === 0x2c) {
      const left = bytes[pos] | (bytes[pos + 1] << 8);
      const top = bytes[pos + 2] | (bytes[pos + 3] << 8);
      const fw = bytes[pos + 4] | (bytes[pos + 5] << 8);
      const fh = bytes[pos + 6] | (bytes[pos + 7] << 8);
      const fPacked = bytes[pos + 8];
      pos += 9;

      let lct = gct;
      if (fPacked & 0x80) {
        const lctSize = 3 * (1 << ((fPacked & 0x07) + 1));
        lct = bytes.subarray(pos, pos + lctSize);
        pos += lctSize;
      }
      const interlaced = (fPacked & 0x40) !== 0;
      const minCodeSize = bytes[pos++];
      const lzwData = readSubBlocks();
      if (!lct || fw <= 0 || fh <= 0) continue;

      const prevBackup =
        disposal === 3 ? compCtx.getImageData(0, 0, screenW, screenH) : null;

      const pixels = lzwDecode(minCodeSize, lzwData, fw * fh);
      const patchCanvas = document.createElement('canvas');
      patchCanvas.width = fw;
      patchCanvas.height = fh;
      const patchCtx = patchCanvas.getContext('2d')!;
      const imgData = patchCtx.createImageData(fw, fh);
      const dst = imgData.data;

      const mapRow = (rowIdx: number): number => {
        if (!interlaced) return rowIdx;
        const passes = [
          { start: 0, step: 8 },
          { start: 4, step: 8 },
          { start: 2, step: 4 },
          { start: 1, step: 2 },
        ];
        let count = 0;
        for (const p of passes) {
          const rowsInPass = Math.ceil((fh - p.start) / p.step);
          if (rowIdx < count + rowsInPass) {
            return p.start + (rowIdx - count) * p.step;
          }
          count += rowsInPass;
        }
        return rowIdx;
      };

      for (let y = 0; y < fh; y++) {
        const destY = mapRow(y);
        for (let x = 0; x < fw; x++) {
          const cIdx = pixels[y * fw + x];
          const dOff = (destY * fw + x) * 4;
          if (cIdx === transparentIdx) {
            dst[dOff + 3] = 0;
          } else {
            const cOff = cIdx * 3;
            dst[dOff] = lct[cOff] ?? 0;
            dst[dOff + 1] = lct[cOff + 1] ?? 0;
            dst[dOff + 2] = lct[cOff + 2] ?? 0;
            dst[dOff + 3] = 255;
          }
        }
      }

      patchCtx.putImageData(imgData, 0, 0);
      compCtx.drawImage(patchCanvas, left, top);

      const snap = document.createElement('canvas');
      snap.width = screenW;
      snap.height = screenH;
      snap.getContext('2d')!.drawImage(compCanvas, 0, 0);
      frames.push({ canvas: snap, delayMs });

      if (disposal === 2) {
        compCtx.clearRect(left, top, fw, fh);
      } else if (disposal === 3 && prevBackup) {
        compCtx.putImageData(prevBackup, 0, 0);
      }

      delayMs = 100;
      disposal = 0;
      transparentIdx = -1;
      if (frames.length >= 240) break; // safety cap for huge GIFs
    } else {
      break;
    }
  }
  return frames;
}

/**
 * Manages live animated MP4 / WebM (`VideoTexture`) and Animated GIF (`CanvasTexture`)
 * playback mapped cleanly in exact 2:1 cover-fit aspect ratio onto the 3D PS2 front sticker!
 */
export class AnimatedStickerController {
  public readonly kind: 'video' | 'gif';
  public readonly texture: THREE.Texture;

  private videoEl: HTMLVideoElement | null = null;
  private gifCanvas: HTMLCanvasElement | null = null;
  private gifCtx: CanvasRenderingContext2D | null = null;
  private gifFrames: DecodedGifFrame[] = [];
  private gifFrameIndex = 0;
  private gifElapsedMs = 0;
  private playing = true;
  private disposed = false;

  private constructor(
    kind: 'video' | 'gif',
    texture: THREE.Texture,
    videoEl: HTMLVideoElement | null = null,
    gifCanvas: HTMLCanvasElement | null = null,
    gifCtx: CanvasRenderingContext2D | null = null
  ) {
    this.kind = kind;
    this.texture = texture;
    this.videoEl = videoEl;
    this.gifCanvas = gifCanvas;
    this.gifCtx = gifCtx;
  }

  public static createVideo(url: string, playing = true): AnimatedStickerController {
    const video = document.createElement('video');
    video.src = url;
    video.loop = true;
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = 'anonymous';
    video.preload = 'auto';

    const tex = new THREE.VideoTexture(video);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.generateMipmaps = false;

    const applyCoverAspect = () => {
      if (!video.videoWidth || !video.videoHeight) return;
      const vidAspect = video.videoWidth / video.videoHeight;
      const bayAspect = 2.0; // Exact 2:1 PS2 sticker bay!
      if (vidAspect > bayAspect) {
        const rx = bayAspect / vidAspect;
        tex.repeat.set(rx, 1);
        tex.offset.set((1 - rx) * 0.5, 0);
      } else {
        const ry = vidAspect / bayAspect;
        tex.repeat.set(1, ry);
        tex.offset.set(0, (1 - ry) * 0.5);
      }
      tex.needsUpdate = true;
    };

    video.addEventListener('loadedmetadata', applyCoverAspect);
    video.addEventListener('loadeddata', () => {
      applyCoverAspect();
      if (playing) {
        video.play().catch(() => {
          // Autoplay policy fallback handled silently
        });
      }
    });

    if (playing) {
      video.play().catch(() => {
        // Will retry on loadeddata
      });
    }

    const ctrl = new AnimatedStickerController('video', tex, video);
    ctrl.playing = playing;
    return ctrl;
  }

  public static createGif(url: string, playing = true): AnimatedStickerController {
    const canvas = document.createElement('canvas');
    canvas.width = 960;
    canvas.height = 480; // Exact 2:1 PS2 sticker ratio
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#111317';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;

    const ctrl = new AnimatedStickerController('gif', tex, null, canvas, ctx);
    ctrl.playing = playing;
    ctrl.loadGifFrames(url);
    return ctrl;
  }

  private drawCoverToGifCanvas(src: CanvasImageSource, srcW: number, srcH: number) {
    if (!this.gifCanvas || !this.gifCtx || srcW <= 0 || srcH <= 0) return;
    const cw = this.gifCanvas.width;
    const ch = this.gifCanvas.height;
    const scale = Math.max(cw / srcW, ch / srcH);
    const dw = srcW * scale;
    const dh = srcH * scale;
    const dx = (cw - dw) * 0.5;
    const dy = (ch - dh) * 0.5;
    this.gifCtx.clearRect(0, 0, cw, ch);
    this.gifCtx.drawImage(src, dx, dy, dw, dh);
    this.texture.needsUpdate = true;
  }

  private async loadGifFrames(url: string) {
    try {
      const resp = await fetch(url);
      const buffer = await resp.arrayBuffer();
      if (this.disposed) return;

      // 1. Prefer native browser ImageDecoder API (hardware-accurate GIF disposal & timing!)
      const WinImageDecoder = (
        window as unknown as {
          ImageDecoder?: new (init: { data: ArrayBuffer; type: string }) => {
            tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
            decode: (opts: { frameIndex: number }) => Promise<{
              image: VideoFrame;
            }>;
            close: () => void;
          };
        }
      ).ImageDecoder;

      if (WinImageDecoder) {
        try {
          const decoder = new WinImageDecoder({ data: buffer.slice(0), type: 'image/gif' });
          await decoder.tracks.ready;
          const total = Math.min(240, decoder.tracks.selectedTrack?.frameCount ?? 1);
          const decoded: DecodedGifFrame[] = [];

          for (let i = 0; i < total; i++) {
            if (this.disposed) {
              decoder.close();
              return;
            }
            const { image } = await decoder.decode({ frameIndex: i });
            const w = image.displayWidth || image.codedWidth;
            const h = image.displayHeight || image.codedHeight;
            const frameCanvas = document.createElement('canvas');
            frameCanvas.width = w;
            frameCanvas.height = h;
            frameCanvas.getContext('2d')!.drawImage(image, 0, 0, w, h);
            const delayMs = Math.max(20, Math.round((image.duration ?? 80000) / 1000));
            image.close();
            decoded.push({ canvas: frameCanvas, delayMs });

            // Paint frame 0 immediately so there's zero wait!
            if (i === 0) {
              this.drawCoverToGifCanvas(frameCanvas, w, h);
            }
          }
          decoder.close();
          if (!this.disposed && decoded.length > 0) {
            this.gifFrames = decoded;
            this.gifFrameIndex = 0;
            this.gifElapsedMs = 0;
            return;
          }
        } catch {
          // Fall through cleanly to pure-JS GIF89a decoder
        }
      }

      // 2. Universal pure-JS GIF89a fallback decoder (works on Safari/Firefox too!)
      const fallbackFrames = decodeGifFallback(buffer);
      if (!this.disposed && fallbackFrames.length > 0) {
        this.gifFrames = fallbackFrames;
        this.gifFrameIndex = 0;
        this.gifElapsedMs = 0;
        const first = fallbackFrames[0].canvas;
        this.drawCoverToGifCanvas(first, first.width, first.height);
        return;
      }

      // 3. Last-resort single-frame img load
      const img = new Image();
      img.onload = () => {
        if (!this.disposed) {
          this.drawCoverToGifCanvas(img, img.width, img.height);
        }
      };
      img.src = url;
    } catch {
      // Ignore fetch/abort on rapid replace
    }
  }

  public setPlaying(playing: boolean) {
    this.playing = playing;
    if (this.videoEl) {
      if (playing) {
        this.videoEl.play().catch(() => {});
      } else {
        this.videoEl.pause();
      }
    }
  }

  public update(deltaSec: number) {
    if (this.disposed || !this.playing) return;
    if (this.kind === 'gif' && this.gifFrames.length > 1) {
      this.gifElapsedMs += deltaSec * 1000;
      const cur = this.gifFrames[this.gifFrameIndex];
      if (this.gifElapsedMs >= cur.delayMs) {
        this.gifElapsedMs %= cur.delayMs;
        this.gifFrameIndex = (this.gifFrameIndex + 1) % this.gifFrames.length;
        const next = this.gifFrames[this.gifFrameIndex].canvas;
        this.drawCoverToGifCanvas(next, next.width, next.height);
      }
    }
  }

  /**
   * Captures the currently displayed frame of the MP4/GIF onto an HTMLImageElement / Canvas
   * so static .GLB export cleanly embeds the active frame!
   */
  public captureStillCanvas(): HTMLCanvasElement | null {
    if (this.kind === 'gif' && this.gifCanvas) {
      return this.gifCanvas;
    }
    if (this.kind === 'video' && this.videoEl && this.videoEl.videoWidth > 0) {
      const out = document.createElement('canvas');
      out.width = 960;
      out.height = 480;
      const ctx = out.getContext('2d')!;
      const vw = this.videoEl.videoWidth;
      const vh = this.videoEl.videoHeight;
      const scale = Math.max(out.width / vw, out.height / vh);
      const dw = vw * scale;
      const dh = vh * scale;
      ctx.drawImage(this.videoEl, (out.width - dw) * 0.5, (out.height - dh) * 0.5, dw, dh);
      return out;
    }
    return null;
  }

  public dispose() {
    this.disposed = true;
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
      this.videoEl = null;
    }
    this.gifFrames = [];
    this.texture.dispose();
  }
}
