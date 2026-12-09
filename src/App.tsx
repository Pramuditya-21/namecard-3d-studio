import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  Box,
  Camera,
  Copy,
  Download,
  FlipHorizontal2,
  Hand,
  Link2,
  Maximize2,
  Minimize2,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Sparkles,
  Sun,
  Waves,
} from 'lucide-react';
import {
  CameraViewId,
  CardData,
  LightingConfig,
  LightingPresetId,
  MaterialConfig,
  PresetId,
  SceneConfig,
  SceneStats,
} from './types/card';
import { CARD_PRESETS, LIGHTING_PRESETS, PRESET_LIST } from './data/presets';
import { StageManager } from './engine/StageManager';
import { CustomArtworkImages } from './engine/proceduralTextures';
import { triggerBlobDownload } from './engine/glbExporter';
import { InspectorPanel, InspectorTab } from './components/InspectorPanel';
import { ExportModal } from './components/ExportModal';
import { buildShareUrl, parseShareUrl } from './utils/shareState';

const INITIAL_PRESET: PresetId = 'ps2';

function isLanyardPreset(id: PresetId): boolean {
  return id === 'beyond' || id === 'm22' || id === 'esco';
}

function buildLightingState(presetId: LightingPresetId): LightingConfig {
  return {
    preset: presetId,
    ...LIGHTING_PRESETS[presetId].config,
  };
}

function useLoadedImage(url: string | null): HTMLImageElement | null {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!url) {
      setImg(null);
      return;
    }
    let cancelled = false;
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => {
      if (!cancelled) setImg(image);
    };
    image.onerror = () => {
      if (!cancelled) setImg(null);
    };
    image.src = url;
    return () => {
      cancelled = true;
    };
  }, [url]);
  return img;
}

export default function App() {
  const sharedInitial = useMemo(() => parseShareUrl(), []);

  const stageContainerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<StageManager | null>(null);

  const [presetId, setPresetId] = useState<PresetId>(
    sharedInitial?.presetId ?? INITIAL_PRESET
  );
  const [cardData, setCardData] = useState<CardData>(() =>
    sharedInitial ? sharedInitial.cardData : { ...CARD_PRESETS[INITIAL_PRESET].defaultData }
  );
  const [material, setMaterial] = useState<MaterialConfig>(() =>
    sharedInitial
      ? sharedInitial.material
      : { ...CARD_PRESETS[INITIAL_PRESET].defaultMaterial }
  );
  const [lighting, setLighting] = useState<LightingConfig>(() =>
    sharedInitial
      ? sharedInitial.lighting
      : buildLightingState(CARD_PRESETS[INITIAL_PRESET].recommendedLighting)
  );
  const [sceneConfig, setSceneConfig] = useState<SceneConfig>({
    autoRotate: false,
    autoRotateSpeed: 1.4,
    floatMotion: true,
    showShadow: true,
    handTilt: sharedInitial?.handTilt ?? false,
    hangPhysics: sharedInitial?.hangPhysics ?? isLanyardPreset(sharedInitial?.presetId ?? INITIAL_PRESET),
    layoutMode: sharedInitial?.layoutMode ?? 'single',
  });

  const [activeTab, setActiveTab] = useState<InspectorTab>('style');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [presentMode, setPresentMode] = useState(sharedInitial?.present ?? false);
  const [exportOpen, setExportOpen] = useState(false);
  const [fontsVersion, setFontsVersion] = useState(0);

  const [lightHud, setLightHud] = useState<{
    angle: number;
    elevation: number;
  } | null>(null);
  const [recordingPct, setRecordingPct] = useState<number | null>(null);

  const [stats, setStats] = useState<SceneStats>({
    triangles: 0,
    meshes: 0,
    widthMm: 86,
    heightMm: 54,
    thicknessMm: 1.2,
  });
  const [toast, setToast] = useState<string | null>(null);

  const customLogoImg = useLoadedImage(cardData.customLogoUrl);
  const customFrontImg = useLoadedImage(cardData.customFrontArtworkUrl);
  const customBackImg = useLoadedImage(cardData.customBackArtworkUrl);

  const ps2FrontStickerImg = useLoadedImage(
    cardData.ps2.frontStickerMediaType === 'image' ? cardData.ps2.frontStickerUrl : null
  );
  const ps2BackStickerImg = useLoadedImage(cardData.ps2.backStickerUrl);
  const ps2TopLogoImg = useLoadedImage(cardData.ps2.topLogoUrl);
  const ps2MidLogoImg = useLoadedImage(cardData.ps2.middleLogoUrl);
  const ps2BotLogoImg = useLoadedImage(cardData.ps2.bottomLogoUrl);
  const ps2BackLogoImg = useLoadedImage(cardData.ps2.backLogoUrl);

  const artworkImages = useMemo<CustomArtworkImages>(
    () => ({
      logo: customLogoImg,
      front: customFrontImg,
      back: customBackImg,
      ps2: {
        frontSticker: ps2FrontStickerImg,
        backSticker: ps2BackStickerImg,
        topLogo: ps2TopLogoImg,
        middleLogo: ps2MidLogoImg,
        bottomLogo: ps2BotLogoImg,
        backLogo: ps2BackLogoImg,
      },
    }),
    [
      customLogoImg,
      customFrontImg,
      customBackImg,
      ps2FrontStickerImg,
      ps2BackStickerImg,
      ps2TopLogoImg,
      ps2MidLogoImg,
      ps2BotLogoImg,
      ps2BackLogoImg,
    ]
  );

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Wait for Google Fonts to load so Canvas2D text renders crisply
  useEffect(() => {
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => setFontsVersion((v) => v + 1));
    }
  }, []);

  // Mount Three.js StageManager once
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const manager = new StageManager(el, lighting, sceneConfig, {
      onLightDrag: (angle, elevation, active) => {
        setLighting((prev) => ({
          ...prev,
          lightAngle: angle,
          lightElevation: elevation,
        }));
        setLightHud(active ? { angle, elevation } : null);
      },
    });
    stageRef.current = manager;

    return () => {
      manager.dispose();
      stageRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync card geometry & procedural PBR textures
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!stageRef.current) return;
      const nextStats = stageRef.current.updateCard(
        presetId,
        cardData,
        material,
        artworkImages,
        sceneConfig.layoutMode,
        sceneConfig.hangPhysics
      );
      setStats(nextStats);
    }, 55);

    return () => clearTimeout(timer);
  }, [
    presetId,
    cardData,
    material,
    artworkImages,
    sceneConfig.layoutMode,
    sceneConfig.hangPhysics,
    fontsVersion,
  ]);

  // Sync studio lighting & environment immediately
  useEffect(() => {
    stageRef.current?.applyLighting(lighting);
  }, [lighting]);

  // Sync turntable / float / shadow / hand-tilt settings immediately
  useEffect(() => {
    stageRef.current?.applySceneConfig(sceneConfig);
  }, [sceneConfig]);

  const handleSelectPreset = useCallback((nextId: PresetId) => {
    const def = CARD_PRESETS[nextId];
    const shouldHang = isLanyardPreset(nextId);
    setPresetId(nextId);
    setCardData((prev) => ({
      ...def.defaultData,
      customLogoUrl: prev.customLogoUrl,
      logoScale: prev.logoScale,
      customFrontArtworkUrl: prev.customFrontArtworkUrl,
      customBackArtworkUrl: prev.customBackArtworkUrl,
      autoEmbossArtwork: prev.autoEmbossArtwork,
      invertArtworkEmboss: prev.invertArtworkEmboss,
      ps2: prev.ps2,
    }));
    setMaterial({ ...def.defaultMaterial });
    setLighting(buildLightingState(def.recommendedLighting));
    setSceneConfig((prev) => ({
      ...prev,
      hangPhysics: shouldHang,
      layoutMode: shouldHang ? 'single' : prev.layoutMode,
    }));
  }, []);

  const handleResetCurrentPreset = useCallback(() => {
    const def = CARD_PRESETS[presetId];
    setCardData({ ...def.defaultData });
    setMaterial({ ...def.defaultMaterial });
    setLighting(buildLightingState(def.recommendedLighting));
    setSceneConfig((prev) => ({
      ...prev,
      layoutMode: 'single',
      hangPhysics: isLanyardPreset(presetId),
    }));
    stageRef.current?.setCameraView('hero');
    showToast(`Reset ${def.name} to factory finish`);
  }, [presetId, showToast]);

  const handleSelectLightingPreset = useCallback((id: LightingPresetId) => {
    setLighting(buildLightingState(id));
  }, []);

  const handleCameraView = useCallback((view: CameraViewId) => {
    stageRef.current?.setCameraView(view);
  }, []);

  const handleFlip = useCallback(() => {
    stageRef.current?.flipCardView();
  }, []);

  const handleExportPng = useCallback(
    (transparent = false) => {
      if (!stageRef.current) return;
      const dataUrl = stageRef.current.captureSnapshot({ transparent });
      const slug = (cardData.brand || presetId)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${slug}-${transparent ? 'transparent' : 'studio'}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(
        transparent
          ? 'Saved transparent cutout PNG (alpha)'
          : 'Saved high-res studio PNG render'
      );
    },
    [cardData.brand, presetId, showToast]
  );

  const handleRecordSpinVideo = useCallback(
    async (durationSec: number) => {
      if (!stageRef.current || recordingPct !== null) return;
      setRecordingPct(0);
      try {
        const res = await stageRef.current.recordTurntableVideo({
          durationSec,
          onProgress: (pct) => setRecordingPct(pct),
        });
        const slug = (cardData.brand || presetId)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-');
        triggerBlobDownload(res.blob, `${slug}-360-spin.webm`);
        const mb = (res.byteLength / (1024 * 1024)).toFixed(2);
        showToast(`Saved 360° turntable video (${mb} MB)`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Recording failed');
      } finally {
        setRecordingPct(null);
      }
    },
    [cardData.brand, presetId, recordingPct, showToast]
  );

  const handleCopyShareLink = useCallback(async () => {
    const shareUrl = buildShareUrl({
      presetId,
      cardData,
      material,
      lighting,
      layoutMode: sceneConfig.layoutMode,
      handTilt: sceneConfig.handTilt,
      hangPhysics: sceneConfig.hangPhysics,
      present: true,
    });
    window.history.replaceState(null, '', shareUrl);
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Copied interactive Presentation Link to clipboard');
    } catch {
      showToast('Updated URL bar with shareable Presentation Link');
    }
  }, [
    presetId,
    cardData,
    material,
    lighting,
    sceneConfig.layoutMode,
    sceneConfig.handTilt,
    sceneConfig.hangPhysics,
    showToast,
  ]);

  // Studio keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (exportOpen) setExportOpen(false);
        else if (presentMode) setPresentMode(false);
        return;
      }
      if (typing || exportOpen) return;

      if (e.key === 'p' || e.key === 'P') {
        setPresentMode((v) => !v);
      } else if (e.key === 'f' || e.key === 'F') {
        handleFlip();
      } else if (e.key === 'd' || e.key === 'D') {
        setSceneConfig((prev) => {
          const nextLayout = prev.layoutMode === 'single' ? 'dual' : 'single';
          return {
            ...prev,
            layoutMode: nextLayout,
            hangPhysics: nextLayout === 'dual' ? false : prev.hangPhysics,
          };
        });
      } else if (e.key === 'g' || e.key === 'G') {
        setSceneConfig((prev) => {
          const nextHang = !prev.hangPhysics;
          return {
            ...prev,
            hangPhysics: nextHang,
            layoutMode: nextHang ? 'single' : prev.layoutMode,
          };
        });
      } else if (e.key === 'h' || e.key === 'H') {
        setSceneConfig((prev) => ({ ...prev, handTilt: !prev.handTilt }));
      } else if (e.key === 'r' || e.key === 'R') {
        handleCameraView('hero');
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSceneConfig((prev) => ({ ...prev, autoRotate: !prev.autoRotate }));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [exportOpen, presentMode, handleFlip, handleCameraView]);

  const activePreset = CARD_PRESETS[presetId];

  return (
    <div className="relative flex h-screen w-screen overflow-hidden bg-[#08080A] text-zinc-100 select-none">
      {/* ================================================================= */}
      {/* LEFT / MAIN: FULL-BLEED INTERACTIVE 3D STUDIO STAGE               */}
      {/* ================================================================= */}
      <main className="relative flex-1 overflow-hidden">
        <div
          ref={stageContainerRef}
          className="h-full w-full cursor-grab active:cursor-grabbing"
        />

        {/* Studio Top Header (hidden cleanly in Present Mode) */}
        {!presentMode && (
          <header className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2.5 px-4 py-3.5">
            {/* Brand Identity */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-2.5 rounded-full border border-white/[0.1] bg-[#0B0B0E]/75 px-3.5 py-2 backdrop-blur-xl">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-zinc-950">
                <Box className="h-3.5 w-3.5 stroke-[2.2]" />
              </div>
              <div className="leading-none">
                <div className="font-display text-xs font-bold tracking-wide text-white">
                  ATELIER 3D
                </div>
                <div className="font-mono-tech text-[9px] tracking-widest text-zinc-400">
                  NAMECARD STUDIO
                </div>
              </div>
            </div>

            {/* Quick 1-Click 9-Preset Bar */}
            <nav className="pointer-events-auto hidden max-w-[590px] items-center gap-0.5 overflow-x-auto rounded-full border border-white/[0.1] bg-[#0B0B0E]/75 p-1 backdrop-blur-xl xl:flex">
              {PRESET_LIST.map((preset) => {
                const active = preset.id === presetId;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1.5 text-[10.5px] font-medium transition ${
                      active
                        ? 'bg-white text-zinc-950 shadow-sm'
                        : 'text-zinc-300 hover:bg-white/[0.07] hover:text-white'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full border border-black/25"
                      style={{ backgroundColor: preset.swatchAccent }}
                    />
                    {preset.shortName}
                  </button>
                );
              })}
            </nav>

            {/* Primary Actions */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyShareLink}
                title="Copy shareable Presentation Link"
                className="flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#0B0B0E]/75 px-3 py-2 text-xs font-medium text-zinc-200 backdrop-blur-xl transition hover:border-white/30 hover:bg-white/10 hover:text-white"
              >
                <Link2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Share</span>
              </button>

              <button
                type="button"
                onClick={() => setPresentMode(true)}
                title="Full-screen Presentation Mode (P)"
                className="flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-[#0B0B0E]/75 px-3 py-2 text-xs font-medium text-zinc-200 backdrop-blur-xl transition hover:border-white/30 hover:bg-white/10 hover:text-white"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Present</span>
              </button>

              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-xs font-semibold text-zinc-950 shadow-[0_8px_24px_rgba(255,255,255,0.18)] transition hover:bg-zinc-200"
              >
                <Download className="h-3.5 w-3.5" />
                Export
              </button>

              <button
                type="button"
                onClick={() => setInspectorOpen((v) => !v)}
                title={inspectorOpen ? 'Hide Inspector' : 'Show Inspector'}
                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/[0.12] bg-[#0B0B0E]/75 text-zinc-300 backdrop-blur-xl transition hover:border-white/30 hover:text-white"
              >
                {inspectorOpen ? (
                  <PanelRightClose className="h-4 w-4" />
                ) : (
                  <PanelRightOpen className="h-4 w-4" />
                )}
              </button>
            </div>
          </header>
        )}

        {/* Top-Left Subtle Telemetry Pill */}
        {!presentMode && (
          <div className="pointer-events-none absolute top-[68px] left-4 z-20 hidden flex-col gap-1 sm:flex">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-[#0B0B0E]/68 px-3 py-1 font-mono-tech text-[10px] text-zinc-400 backdrop-blur-xl">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              <span className="text-zinc-200">{activePreset.name}</span>
              <span className="text-zinc-600">|</span>
              <span>
                {stats.widthMm}×{stats.heightMm}×{stats.thicknessMm}mm
              </span>
              <span className="text-zinc-600">|</span>
              <span>{stats.triangles.toLocaleString()} tris</span>
            </div>
            <div className="inline-flex w-fit items-center gap-1 rounded-full bg-[#0B0B0E]/55 px-2.5 py-0.5 text-[10px] text-zinc-300 backdrop-blur-md">
              {sceneConfig.hangPhysics && sceneConfig.layoutMode === 'single' ? (
                <>
                  <span className="font-medium text-white">Drag card to pull & swing</span> · Double-click or{' '}
                  <kbd className="font-mono-tech text-white">F</kbd> flip 180° · Drag space to orbit 360°
                </>
              ) : (
                <>
                  Drag 360° · <kbd className="font-mono-tech text-white">Shift</kbd>+Drag light ·{' '}
                  <kbd className="font-mono-tech text-white">F</kbd> flip ·{' '}
                  <kbd className="font-mono-tech text-white">G</kbd> hang ·{' '}
                  <kbd className="font-mono-tech text-white">D</kbd> dual
                </>
              )}
            </div>
          </div>
        )}

        {/* Shift+Drag Direct Studio Light HUD */}
        {lightHud && (
          <div className="pointer-events-none absolute top-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-amber-300/30 bg-zinc-950/90 px-4 py-1.5 font-mono-tech text-[11px] text-amber-100 shadow-2xl backdrop-blur-xl">
            <Sun className="h-3.5 w-3.5 text-amber-300" />
            <span>STUDIO LIGHT RIG</span>
            <span className="text-zinc-600">·</span>
            <span>AZ {lightHud.angle}°</span>
            <span>EL {lightHud.elevation}°</span>
          </div>
        )}

        {/* 360° Video Recording Live Indicator */}
        {recordingPct !== null && (
          <div className="pointer-events-none absolute top-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2.5 rounded-full border border-red-500/40 bg-zinc-950/92 px-4 py-1.5 font-mono-tech text-xs text-red-100 shadow-2xl backdrop-blur-xl">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            <span>REC 360° TURNTABLE</span>
            <span className="text-red-300">{recordingPct}%</span>
          </div>
        )}

        {/* Bottom-Center Interactive Camera & Lighting Stage Dock */}
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-4">
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-full border border-white/[0.11] bg-[#0B0B0E]/78 p-1.5 shadow-[0_16px_48px_rgba(0,0,0,0.55)] backdrop-blur-2xl">
            {/* In Present Mode, include quick preset selector pills right in the dock */}
            {presentMode && (
              <>
                <div className="flex items-center gap-0.5 pr-1">
                  {PRESET_LIST.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSelectPreset(p.id)}
                      className={`rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
                        p.id === presetId
                          ? 'bg-white text-zinc-950'
                          : 'text-zinc-400 hover:bg-white/[0.08] hover:text-white'
                      }`}
                    >
                      {p.shortName}
                    </button>
                  ))}
                </div>
                <div className="mx-1 h-4 w-px bg-white/12" />
              </>
            )}

            {/* Camera Angle Shortcuts */}
            {(
              [
                { id: 'hero', label: '3/4' },
                { id: 'front', label: 'Front' },
                { id: 'edge', label: 'Edge' },
              ] as const
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => handleCameraView(cam.id)}
                className="rounded-full px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.09] hover:text-white"
              >
                {cam.label}
              </button>
            ))}

            <button
              type="button"
              onClick={handleFlip}
              title="Flip Card Front / Back (F)"
              className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.09] hover:text-white"
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" />
              Flip
            </button>

            <div className="mx-1 h-4 w-px bg-white/12" />

            {/* PS2 Quick Live Status Lamp Toggle right in the Stage Dock (also works in Present Mode!) */}
            {presetId === 'ps2' && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setCardData((prev) => ({
                      ...prev,
                      ps2: {
                        ...prev.ps2,
                        availabilityStatus:
                          prev.ps2.availabilityStatus === 'unavailable'
                            ? 'available'
                            : 'unavailable',
                      },
                    }))
                  }
                  title="Toggle Availability Status LED Lamp (Green = Available / Red = Not Available)"
                  className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold transition ${
                    cardData.ps2.availabilityStatus !== 'unavailable'
                      ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                      : 'border-rose-400/50 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      cardData.ps2.availabilityStatus !== 'unavailable'
                        ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                        : 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                    }`}
                  />
                  {cardData.ps2.availabilityStatus !== 'unavailable' ? 'Avail' : 'Not Avail'}
                </button>
                <div className="mx-1 h-4 w-px bg-white/12" />
              </>
            )}

            {/* Interactive Hanging Lanyard Physics Toggle */}
            <button
              type="button"
              onClick={() =>
                setSceneConfig((prev) => {
                  const nextHang = !prev.hangPhysics;
                  return {
                    ...prev,
                    hangPhysics: nextHang,
                    layoutMode: nextHang ? 'single' : prev.layoutMode,
                  };
                })
              }
              title="Hanging Lanyard Physics — Pull, swing & flip 180° (G)"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
                sceneConfig.hangPhysics && sceneConfig.layoutMode === 'single'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <Anchor className="h-3.5 w-3.5" />
              Hang
            </button>

            {/* Dual Card Showcase Toggle */}
            <button
              type="button"
              onClick={() =>
                setSceneConfig((prev) => {
                  const nextLayout = prev.layoutMode === 'single' ? 'dual' : 'single';
                  return {
                    ...prev,
                    layoutMode: nextLayout,
                    hangPhysics: nextLayout === 'dual' ? false : prev.hangPhysics,
                  };
                })
              }
              title="Toggle Single vs Dual Front+Back Card Showcase (D)"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
                sceneConfig.layoutMode === 'dual'
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <Copy className="h-3.5 w-3.5" />
              Dual
            </button>

            {/* Inspect in Hand (Cursor Tilt + Specular Sweep) */}
            <button
              type="button"
              onClick={() =>
                setSceneConfig((prev) => ({ ...prev, handTilt: !prev.handTilt }))
              }
              title="Inspect in Hand — Cursor-reactive tilt & light sweep (H)"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
                sceneConfig.handTilt
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <Hand className="h-3.5 w-3.5" />
              Tilt
            </button>

            <button
              type="button"
              onClick={() =>
                setSceneConfig((prev) => ({ ...prev, autoRotate: !prev.autoRotate }))
              }
              title="Turntable Auto-Rotate (Space)"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
                sceneConfig.autoRotate
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${sceneConfig.autoRotate ? 'animate-spin' : ''}`}
                style={{ animationDuration: '4s' }}
              />
              Spin
            </button>

            <button
              type="button"
              onClick={() =>
                setLighting((prev) => ({ ...prev, sweepAnimate: !prev.sweepAnimate }))
              }
              title="Animate Studio Light Sweep across Metal"
              className={`flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium transition ${
                lighting.sweepAnimate
                  ? 'bg-white text-zinc-950'
                  : 'text-zinc-300 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Sweep
            </button>

            <button
              type="button"
              onClick={() =>
                setSceneConfig((prev) => ({ ...prev, floatMotion: !prev.floatMotion }))
              }
              title="Toggle Subtle Floating Motion"
              className={`flex items-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-medium transition ${
                sceneConfig.floatMotion
                  ? 'bg-white/15 text-white'
                  : 'text-zinc-400 hover:bg-white/[0.09] hover:text-white'
              }`}
            >
              <Waves className="h-3.5 w-3.5" />
            </button>

            <div className="mx-1 h-4 w-px bg-white/12" />

            <button
              type="button"
              onClick={() => handleExportPng(false)}
              title="Quick PNG Studio Snapshot"
              className="flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 transition hover:bg-white/[0.09] hover:text-white"
            >
              <Camera className="h-3.5 w-3.5" />
            </button>

            {presentMode && (
              <button
                type="button"
                onClick={() => setPresentMode(false)}
                title="Exit Presentation Mode (Esc)"
                className="ml-1 flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-medium text-white transition hover:bg-white/25"
              >
                <Minimize2 className="h-3.5 w-3.5" />
                Exit
              </button>
            )}
          </div>
        </div>

        {/* Transient Studio Toast */}
        {toast && (
          <div className="pointer-events-none absolute top-16 left-1/2 z-30 -translate-x-1/2 rounded-full border border-white/15 bg-zinc-950/90 px-4 py-1.5 text-xs font-medium text-zinc-100 shadow-2xl backdrop-blur-xl">
            {toast}
          </div>
        )}
      </main>

      {/* ================================================================= */}
      {/* RIGHT: COLLAPSIBLE STUDIO INSPECTOR                               */}
      {/* ================================================================= */}
      {!presentMode && inspectorOpen && (
        <InspectorPanel
          activeTab={activeTab}
          onTabChange={setActiveTab}
          presetId={presetId}
          onSelectPreset={handleSelectPreset}
          layoutMode={sceneConfig.layoutMode}
          onLayoutModeChange={(layoutMode) =>
            setSceneConfig((prev) => ({
              ...prev,
              layoutMode,
              hangPhysics: layoutMode === 'dual' ? false : prev.hangPhysics,
            }))
          }
          hangPhysics={sceneConfig.hangPhysics}
          onHangPhysicsChange={(hangPhysics) =>
            setSceneConfig((prev) => ({
              ...prev,
              hangPhysics,
              layoutMode: hangPhysics ? 'single' : prev.layoutMode,
            }))
          }
          cardData={cardData}
          onUpdateData={(patch) => setCardData((prev) => ({ ...prev, ...patch }))}
          material={material}
          onUpdateMaterial={(patch) => setMaterial((prev) => ({ ...prev, ...patch }))}
          lighting={lighting}
          onSelectLightingPreset={handleSelectLightingPreset}
          onUpdateLighting={(patch) => setLighting((prev) => ({ ...prev, ...patch }))}
          onResetCurrentPreset={handleResetCurrentPreset}
        />
      )}

      {/* ================================================================= */}
      {/* PRO EXPORT MODAL (.GLB / TRANSPARENT PNG / 360° VIDEO)            */}
      {/* ================================================================= */}
      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        presetId={presetId}
        cardData={cardData}
        material={material}
        artwork={artworkImages}
        layoutMode={sceneConfig.layoutMode}
        stats={stats}
        onExportPng={handleExportPng}
        onRecordSpinVideo={handleRecordSpinVideo}
        getLiveFrontStickerStill={() =>
          stageRef.current?.captureAnimatedFrontStickerStill() ?? null
        }
      />
    </div>
  );
}
