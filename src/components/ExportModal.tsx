import React, { useEffect, useState } from 'react';
import {
  Box,
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  X,
} from 'lucide-react';
import {
  CardData,
  MaterialConfig,
  PresetId,
  SceneStats,
  ShowcaseLayout,
} from '../types/card';
import { CustomArtworkImages } from '../engine/proceduralTextures';
import { exportCardToGlb, triggerBlobDownload } from '../engine/glbExporter';
import { ToggleRow } from './StudioControls';

type ExportTab = 'glb' | 'png' | 'video';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  presetId: PresetId;
  cardData: CardData;
  material: MaterialConfig;
  artwork: CustomArtworkImages;
  layoutMode: ShowcaseLayout;
  stats: SceneStats;
  onExportPng: (transparent: boolean) => void;
  onRecordSpinVideo: (durationSec: number) => void;
  getLiveFrontStickerStill?: () => HTMLCanvasElement | null;
}

export function ExportModal({
  open,
  onClose,
  presetId,
  cardData,
  material,
  artwork,
  layoutMode,
  stats,
  onExportPng,
  onRecordSpinVideo,
  getLiveFrontStickerStill,
}: ExportModalProps) {
  const rawBrand = presetId === 'ps2' ? cardData.ps2.headerTitle || 'ps2-memory-card' : cardData.brand;
  const defaultSlug = (rawBrand || presetId)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const [tab, setTab] = useState<ExportTab>('glb');
  const [filename, setFilename] = useState(`${defaultSlug || presetId}-3d-card`);
  const [resolution, setResolution] = useState<1024 | 2048>(2048);
  const [optimizeForWeb, setOptimizeForWeb] = useState(true);
  const [includeHardware, setIncludeHardware] = useState(true);
  const [realWorldMeters, setRealWorldMeters] = useState(true);
  const [videoDuration, setVideoDuration] = useState<4 | 6 | 8>(6);

  const [exporting, setExporting] = useState(false);
  const [lastResult, setLastResult] = useState<{
    filename: string;
    sizeKb: string;
    triangles: number;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setFilename(`${defaultSlug || presetId}-3d-card`);
      setLastResult(null);
      setErrorMsg(null);
    }
  }, [open, presetId, defaultSlug]);

  if (!open) return null;

  const handleGlbExport = async () => {
    setExporting(true);
    setErrorMsg(null);
    try {
      await new Promise((r) => setTimeout(r, 40));
      // If an animated MP4/GIF is playing on PS2 front sticker, bake its current crisp frame into the .GLB!
      const liveFrame = getLiveFrontStickerStill?.() ?? null;
      const exportArtwork: CustomArtworkImages = liveFrame
        ? {
            ...artwork,
            ps2: {
              ...artwork.ps2,
              frontSticker: liveFrame,
            },
          }
        : artwork;

      const res = await exportCardToGlb({
        presetId,
        data: cardData,
        material,
        artwork: exportArtwork,
        layoutMode,
        filename: filename || `${presetId}-namecard`,
        resolution,
        includeHardware,
        realWorldMeters,
        optimizeForWeb,
      });
      triggerBlobDownload(res.blob, res.filename);
      setLastResult({
        filename: res.filename,
        sizeKb:
          res.byteLength > 1024 * 1024
            ? `${(res.byteLength / (1024 * 1024)).toFixed(2)} MB`
            : `${Math.round(res.byteLength / 1024)} KB`,
        triangles: res.triangles,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to export GLB');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-white/[0.12] bg-[#0E0E12] shadow-[0_32px_90px_rgba(0,0,0,0.85)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/15 bg-white/10">
              <Box className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="font-display text-sm font-semibold text-white">
                Export Studio Assets
              </h2>
              <p className="text-[11px] text-zinc-400">
                GLB 3D Model · Transparent PNG · 360° Turntable Video
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-500 transition hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Export Mode Tabs */}
        <div className="grid grid-cols-3 gap-1 border-b border-white/[0.07] bg-white/[0.02] p-2">
          {(
            [
              { id: 'glb', label: '3D .GLB', Icon: Box },
              { id: 'png', label: 'PNG Render', Icon: ImageIcon },
              { id: 'video', label: '360° Video', Icon: Film },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-medium transition ${
                  active
                    ? 'bg-white text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        {/* =============================================================== */}
        {/* TAB 1: .GLB 3D BINARY ASSET                                     */}
        {/* =============================================================== */}
        {tab === 'glb' && (
          <>
            <div className="space-y-4 p-5">
              {/* Mesh Telemetry Summary */}
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3 text-center">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Dimensions
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-medium text-zinc-200">
                    {stats.widthMm}×{stats.heightMm}mm
                  </div>
                </div>
                <div className="border-x border-white/[0.06]">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Geometry
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-medium text-zinc-200">
                    {stats.triangles.toLocaleString()} tris
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                    Staging
                  </div>
                  <div className="mt-0.5 font-mono-tech text-xs font-medium uppercase text-zinc-200">
                    {layoutMode}
                  </div>
                </div>
              </div>

              {/* Filename */}
              <label className="block space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-400">Export Filename</span>
                <div className="flex items-center rounded-lg border border-white/[0.1] bg-white/[0.03] px-3 focus-within:border-white/40">
                  <input
                    type="text"
                    value={filename}
                    onChange={(e) => setFilename(e.target.value)}
                    className="w-full bg-transparent py-2 text-xs text-white outline-none"
                    placeholder="namecard-3d"
                  />
                  <span className="font-mono-tech text-xs text-zinc-500">.glb</span>
                </div>
              </label>

              {/* Texture Resolution */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-400">
                  Baked PBR Texture Quality
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {([1024, 2048] as const).map((res) => {
                    const active = resolution === res;
                    return (
                      <button
                        key={res}
                        type="button"
                        onClick={() => setResolution(res)}
                        className={`rounded-lg border px-3 py-2 text-left transition ${
                          active
                            ? 'border-white/70 bg-white/12 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/20'
                        }`}
                      >
                        <div className="font-mono-tech text-xs font-semibold">
                          {res === 2048 ? '2K Studio HD' : '1K Fast Web'}
                        </div>
                        <div className="text-[10px] text-zinc-500">
                          {res === 2048 ? 'Crisp close-up emboss' : 'Ultra-light embed'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Toggles */}
              <div className="space-y-2">
                <ToggleRow
                  label="Compact Web-Optimized .GLB"
                  description="Smart glTF 2.0 JPEG texture compression (~70% smaller)"
                  checked={optimizeForWeb}
                  onChange={setOptimizeForWeb}
                />
                <ToggleRow
                  label="Include 3D Hardware & Attachments"
                  description="Export lanyard, clasp, coin medallion & opal inlay"
                  checked={includeHardware}
                  onChange={setIncludeHardware}
                />
                <ToggleRow
                  label="Real-World Metric Scale (Meters)"
                  description="Matches exact mm dimensions in Blender & AR Quick Look"
                  checked={realWorldMeters}
                  onChange={setRealWorldMeters}
                />
              </div>

              {lastResult && (
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-200">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">Exported {lastResult.filename}</div>
                    <div className="font-mono-tech text-[10px] text-emerald-300/80">
                      {lastResult.sizeKb} · {lastResult.triangles.toLocaleString()} tris · glTF 2.0
                      Binary
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                  {errorMsg}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 border-t border-white/[0.08] bg-white/[0.02] px-5 py-3.5">
              <button
                type="button"
                disabled={exporting}
                onClick={handleGlbExport}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-60"
              >
                {exporting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Optimizing & Baking .GLB...
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5" />
                    Download .GLB
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 2: STUDIO & TRANSPARENT PNG SNAPSHOT                        */}
        {/* =============================================================== */}
        {tab === 'png' && (
          <div className="space-y-3 p-5">
            <p className="text-xs leading-relaxed text-zinc-400">
              Capture the exact current camera angle and lighting setup directly as a crisp PNG
              render for decks, portfolios, or hero sections.
            </p>

            <button
              type="button"
              onClick={() => onExportPng(true)}
              className="flex w-full items-center justify-between rounded-xl border border-white/25 bg-white/10 px-4 py-3.5 text-left transition hover:bg-white/15"
            >
              <div>
                <div className="text-xs font-semibold text-white">
                  Transparent Cutout PNG (Alpha)
                </div>
                <div className="mt-0.5 text-[10px] text-zinc-400">
                  No background — ready to drop straight into Figma, Keynote, or web heroes
                </div>
              </div>
              <Download className="h-4 w-4 shrink-0 text-white" />
            </button>

            <button
              type="button"
              onClick={() => onExportPng(false)}
              className="flex w-full items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3.5 text-left transition hover:border-white/20 hover:bg-white/[0.06]"
            >
              <div>
                <div className="text-xs font-semibold text-zinc-100">
                  Full Studio Cyclorama PNG
                </div>
                <div className="mt-0.5 text-[10px] text-zinc-500">
                  Includes studio backdrop vignette, contact shadow & specular bloom
                </div>
              </div>
              <ImageIcon className="h-4 w-4 shrink-0 text-zinc-300" />
            </button>
          </div>
        )}

        {/* =============================================================== */}
        {/* TAB 3: 360° TURNTABLE VIDEO RECORDER (.WEBM)                    */}
        {/* =============================================================== */}
        {tab === 'video' && (
          <>
            <div className="space-y-4 p-5">
              <p className="text-xs leading-relaxed text-zinc-400">
                Record a silky 60fps 360° seamless turntable showcase with subtle specular light
                sweep — ready for Behance, X, Instagram, or client previews.
              </p>

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-400">
                  Turntable Loop Duration
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {([4, 6, 8] as const).map((sec) => {
                    const active = videoDuration === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setVideoDuration(sec)}
                        className={`rounded-lg border px-3 py-2 text-center transition ${
                          active
                            ? 'border-white/70 bg-white/12 text-white'
                            : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/20'
                        }`}
                      >
                        <div className="font-mono-tech text-xs font-semibold">{sec}s</div>
                        <div className="text-[10px] text-zinc-500">
                          {sec === 4 ? 'Snappy' : sec === 6 ? 'Smooth' : 'Editorial'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3 text-[11px] text-zinc-400">
                Format: <span className="font-mono-tech text-zinc-200">WebM (VP9 · 60fps)</span>.
                The export modal hides automatically while recording so you can watch the full
                360° loop cleanly.
              </div>
            </div>

            <div className="flex items-center gap-2 border-t border-white/[0.08] bg-white/[0.02] px-5 py-3.5">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRecordSpinVideo(videoDuration);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200"
              >
                <Film className="h-3.5 w-3.5" />
                Record {videoDuration}s 360° Spin Video
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
