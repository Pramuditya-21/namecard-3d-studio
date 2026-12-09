import React, { useRef } from 'react';
import {
  Layers,
  Type,
  Sun,
  Upload,
  Trash2,
  RotateCcw,
  Sparkles,
  ImagePlus,
  Copy,
  Square,
  Eye,
  EyeOff,
  Sticker,
  Play,
  Pause,
} from 'lucide-react';
import {
  CardData,
  CardFinish,
  LightingConfig,
  LightingPresetId,
  MaterialConfig,
  PresetId,
  Ps2Customization,
  ShowcaseLayout,
} from '../types/card';
import { CARD_PRESETS, LIGHTING_LIST, PRESET_LIST } from '../data/presets';
import {
  ColorRow,
  InteractiveLightPad,
  SectionLabel,
  SliderRow,
  ToggleRow,
} from './StudioControls';

export type InspectorTab = 'style' | 'content' | 'lighting';

interface InspectorPanelProps {
  activeTab: InspectorTab;
  onTabChange: (tab: InspectorTab) => void;
  presetId: PresetId;
  onSelectPreset: (id: PresetId) => void;
  layoutMode: ShowcaseLayout;
  onLayoutModeChange: (mode: ShowcaseLayout) => void;
  hangPhysics: boolean;
  onHangPhysicsChange: (enabled: boolean) => void;
  cardData: CardData;
  onUpdateData: (patch: Partial<CardData>) => void;
  material: MaterialConfig;
  onUpdateMaterial: (patch: Partial<MaterialConfig>) => void;
  lighting: LightingConfig;
  onSelectLightingPreset: (id: LightingPresetId) => void;
  onUpdateLighting: (patch: Partial<LightingConfig>) => void;
  onResetCurrentPreset: () => void;
}

const FINISH_OPTIONS: { id: CardFinish; label: string }[] = [
  { id: 'machined-chrome', label: 'Machined Chrome' },
  { id: 'brushed-metal', label: 'Brushed Metal' },
  { id: 'satin-anodized', label: 'Satin Anodized' },
  { id: 'raw-steel', label: 'Raw Scratched Steel' },
  { id: 'matte-obsidian', label: 'Matte Obsidian' },
  { id: 'frosted-acrylic', label: 'Frosted Acrylic' },
];

const METAL_SWATCHES = [
  '#d7dbe0',
  '#363942',
  '#0c0d0f',
  '#c9cdd2',
  '#c7a775',
  '#26272b',
  '#cfd6df',
  '#bcc1c8',
];

const ACCENT_SWATCHES = [
  '#ff5a14',
  '#e84819',
  '#0b39b8',
  '#38bdf8',
  '#c7a775',
  '#e4e4e7',
  '#10b981',
  '#a855f7',
];

const BACKDROP_SWATCHES = [
  '#050507',
  '#110f0e',
  '#060912',
  '#22242a',
  '#6d7075',
  '#c6cbd2',
];

export function InspectorPanel({
  activeTab,
  onTabChange,
  presetId,
  onSelectPreset,
  layoutMode,
  onLayoutModeChange,
  hangPhysics,
  onHangPhysicsChange,
  cardData,
  onUpdateData,
  material,
  onUpdateMaterial,
  lighting,
  onSelectLightingPreset,
  onUpdateLighting,
  onResetCurrentPreset,
}: InspectorPanelProps) {
  const logoInputRef = useRef<HTMLInputElement>(null);
  const frontArtInputRef = useRef<HTMLInputElement>(null);
  const backArtInputRef = useRef<HTMLInputElement>(null);
  const ps2FrontStickerRef = useRef<HTMLInputElement>(null);
  const ps2BackStickerRef = useRef<HTMLInputElement>(null);
  const ps2TopLogoRef = useRef<HTMLInputElement>(null);
  const ps2MidLogoRef = useRef<HTMLInputElement>(null);
  const ps2BotLogoRef = useRef<HTMLInputElement>(null);
  const ps2BackLogoRef = useRef<HTMLInputElement>(null);
  const activePreset = CARD_PRESETS[presetId];

  const updatePs2 = (patch: Partial<Ps2Customization>) => {
    onUpdateData({
      ps2: {
        ...cardData.ps2,
        ...patch,
      },
    });
  };

  const handlePs2FrontStickerFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const isVideo =
      file.type.startsWith('video/') ||
      lower.endsWith('.mp4') ||
      lower.endsWith('.webm') ||
      lower.endsWith('.mov');
    const isGif = file.type === 'image/gif' || lower.endsWith('.gif');

    // Revoke previous blob URL if one was active
    if (cardData.ps2.frontStickerUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(cardData.ps2.frontStickerUrl);
    }

    if (isVideo || isGif) {
      const objectUrl = URL.createObjectURL(file);
      updatePs2({
        frontStickerUrl: objectUrl,
        frontStickerMediaType: isVideo ? 'video' : 'gif',
        frontStickerPlaying: true,
      });
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          updatePs2({
            frontStickerUrl: reader.result,
            frontStickerMediaType: 'image',
            frontStickerPlaying: true,
          });
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleRemovePs2FrontSticker = () => {
    if (cardData.ps2.frontStickerUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(cardData.ps2.frontStickerUrl);
    }
    updatePs2({
      frontStickerUrl: null,
      frontStickerMediaType: 'image',
      frontStickerPlaying: true,
    });
  };

  const handlePs2ImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    field:
      | 'frontStickerUrl'
      | 'backStickerUrl'
      | 'topLogoUrl'
      | 'middleLogoUrl'
      | 'bottomLogoUrl'
      | 'backLogoUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const showPatch: Partial<Ps2Customization> = {};
        if (field === 'topLogoUrl') showPatch.showTopLogo = true;
        if (field === 'middleLogoUrl') showPatch.showMiddleLogo = true;
        if (field === 'bottomLogoUrl') showPatch.showBottomLogo = true;
        if (field === 'backLogoUrl') showPatch.showBackLogos = true;
        updatePs2({ [field]: reader.result, ...showPatch });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleImageFile = (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'customLogoUrl' | 'customFrontArtworkUrl' | 'customBackArtworkUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateData({ [field]: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const hasCustomArtwork = Boolean(
    cardData.customFrontArtworkUrl || cardData.customBackArtworkUrl
  );

  const hardwareLabel =
    presetId === 'ps2'
      ? 'Gold Connector Pins & Bezels'
      : presetId === 'prism'
        ? '3D Metallic Medallion'
        : presetId === 'a24'
          ? 'Iridescent Opal Window Inlay'
          : presetId === 'esco'
            ? 'Curved S-Ribbon Lanyard & Buckle'
            : presetId === 'beyond'
              ? 'Woven Ribbon Lanyard'
              : 'Swivel Clasp & Leather Strap';

  return (
    <aside className="flex h-full w-[340px] shrink-0 flex-col border-l border-white/[0.08] bg-[#0B0B0E]/92 backdrop-blur-2xl">
      {/* Studio Inspector Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 border-b border-white/[0.08] p-2">
        {(
          [
            { id: 'style', label: 'Style', Icon: Layers },
            { id: 'content', label: 'Content', Icon: Type },
            { id: 'lighting', label: 'Lighting', Icon: Sun },
          ] as const
        ).map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onTabChange(id)}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-[11px] font-medium transition ${
                active
                  ? 'bg-white text-zinc-950 shadow-sm'
                  : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
        {/* =============================================================== */}
        {/* TAB 1: STYLE & PRESETS                                          */}
        {/* =============================================================== */}
        {activeTab === 'style' && (
          <>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  9 Signature Presets
                </span>
                <button
                  type="button"
                  onClick={onResetCurrentPreset}
                  className="flex items-center gap-1 text-[10px] text-zinc-500 transition hover:text-zinc-200"
                  title="Reset current preset to defaults"
                >
                  <RotateCcw className="h-2.5 w-2.5" />
                  Reset
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {PRESET_LIST.map((preset) => {
                  const selected = preset.id === presetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      className={`group relative flex flex-col overflow-hidden rounded-xl border p-2.5 text-left transition ${
                        selected
                          ? 'border-white/70 bg-white/[0.09] shadow-[0_0_24px_rgba(255,255,255,0.08)]'
                          : 'border-white/[0.07] bg-white/[0.02] hover:border-white/[0.18] hover:bg-white/[0.05]'
                      }`}
                    >
                      <div className="relative mb-2 flex h-10 w-full items-center justify-between overflow-hidden rounded-lg border border-white/10 px-2">
                        <div
                          className="absolute inset-0 opacity-95 transition-transform duration-300 group-hover:scale-105"
                          style={{ background: preset.swatchGradient }}
                        />
                        <span className="relative z-10 rounded bg-black/55 px-1.5 py-0.5 font-mono-tech text-[8px] font-semibold tracking-wider text-white backdrop-blur-sm">
                          {preset.tag}
                        </span>
                        <span
                          className="relative z-10 h-2.5 w-2.5 rounded-full border border-white/50 shadow"
                          style={{ backgroundColor: preset.swatchAccent }}
                        />
                      </div>

                      <div className="text-xs font-semibold text-zinc-100">
                        {preset.name}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-zinc-500">
                        {preset.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Single vs Dual Showcase Composition + Interactive Hanging Physics */}
            <div className="space-y-2">
              <SectionLabel>Presentation Staging</SectionLabel>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onLayoutModeChange('single')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition ${
                    layoutMode === 'single'
                      ? 'border-white/65 bg-white/12 text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                  }`}
                >
                  <Square className="h-3.5 w-3.5" />
                  Single Card
                </button>
                <button
                  type="button"
                  onClick={() => onLayoutModeChange('dual')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] font-medium transition ${
                    layoutMode === 'dual'
                      ? 'border-white/65 bg-white/12 text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                  }`}
                >
                  <Copy className="h-3.5 w-3.5" />
                  Dual Front + Back
                </button>
              </div>
              <ToggleRow
                label="Hanging Lanyard Physics"
                description="Pull, swing & double-click to flip 180° on swivel clip"
                checked={hangPhysics && layoutMode === 'single'}
                onChange={onHangPhysicsChange}
              />
            </div>

            <div className="space-y-3">
              <SectionLabel>Surface Finish</SectionLabel>

              <div className="grid grid-cols-2 gap-1.5">
                {FINISH_OPTIONS.map((opt) => {
                  const active = material.finish === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateMaterial({ finish: opt.id })}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        active
                          ? 'border-white/60 bg-white/12 text-white'
                          : 'border-white/[0.06] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <ColorRow
                label="Primary Material"
                value={material.baseColor}
                swatches={METAL_SWATCHES}
                onChange={(baseColor) => onUpdateMaterial({ baseColor })}
              />

              <ColorRow
                label={
                  presetId === 'prism'
                    ? 'Medallion Coin Color'
                    : presetId === 'a24'
                      ? 'Opal Prism Accent'
                      : presetId === 'beyond' || presetId === 'esco'
                        ? 'Lanyard Accent'
                        : 'Accent / Hardware'
                }
                value={material.accentColor}
                swatches={ACCENT_SWATCHES}
                onChange={(accentColor) => onUpdateMaterial({ accentColor })}
              />

              {(presetId === 'quantum' || presetId === 'm22' || presetId === 'beyond') && (
                <ColorRow
                  label={
                    presetId === 'quantum'
                      ? 'Back Cotton Stock'
                      : presetId === 'm22'
                        ? 'Brass Backplate'
                        : 'Inner Card Stock'
                  }
                  value={material.secondaryColor}
                  onChange={(secondaryColor) => onUpdateMaterial({ secondaryColor })}
                />
              )}
            </div>

            <div className="space-y-3">
              <SectionLabel>Physical Optics & Relief</SectionLabel>

              <SliderRow
                label="Metalness"
                value={material.metalness}
                min={0}
                max={1}
                step={0.02}
                onChange={(metalness) => onUpdateMaterial({ metalness })}
              />
              <SliderRow
                label="Optical Anisotropy"
                value={material.anisotropy}
                min={0}
                max={1}
                step={0.02}
                onChange={(anisotropy) => onUpdateMaterial({ anisotropy })}
              />
              <SliderRow
                label="Surface Roughness"
                value={material.roughness}
                min={0.08}
                max={0.88}
                step={0.02}
                onChange={(roughness) => onUpdateMaterial({ roughness })}
              />
              <SliderRow
                label="Clearcoat Sheen"
                value={material.clearcoat}
                min={0}
                max={1}
                step={0.02}
                onChange={(clearcoat) => onUpdateMaterial({ clearcoat })}
              />
              <SliderRow
                label="Emboss / Stamp Depth"
                value={material.embossDepth}
                min={0.2}
                max={5.0}
                step={0.1}
                decimals={1}
                onChange={(embossDepth) => onUpdateMaterial({ embossDepth })}
              />
              <SliderRow
                label="Slab Thickness"
                value={material.thickness * 25}
                min={0.7}
                max={10.5}
                step={0.1}
                decimals={1}
                unit=" mm"
                onChange={(mm) => onUpdateMaterial({ thickness: mm / 25 })}
              />
              <SliderRow
                label="Corner Radius"
                value={material.cornerRadius * 25}
                min={0.4}
                max={8.5}
                step={0.2}
                decimals={1}
                unit=" mm"
                onChange={(mm) => onUpdateMaterial({ cornerRadius: mm / 25 })}
              />
            </div>

            {(presetId === 'ps2' ||
              presetId === 'beyond' ||
              presetId === 'm22' ||
              presetId === 'prism' ||
              presetId === 'a24' ||
              presetId === 'esco' ||
              presetId === 'kairos') && (
              <div className="space-y-2">
                <SectionLabel>3D Hardware Attachments</SectionLabel>

                {(presetId === 'ps2' ||
                  presetId === 'beyond' ||
                  presetId === 'm22' ||
                  presetId === 'prism' ||
                  presetId === 'a24' ||
                  presetId === 'esco') && (
                  <ToggleRow
                    label={hardwareLabel}
                    description="Included in real-time scene & GLB export"
                    checked={material.showHardware}
                    onChange={(showHardware) => onUpdateMaterial({ showHardware })}
                  />
                )}

                {presetId === 'm22' && (
                  <ToggleRow
                    label="Angled Brass Backplate"
                    description="Secondary metallic counter-card behind badge"
                    checked={material.showBackCard}
                    onChange={(showBackCard) => onUpdateMaterial({ showBackCard })}
                  />
                )}

                {(presetId === 'ps2' || presetId === 'beyond' || presetId === 'kairos') && (
                  <ToggleRow
                    label={
                      presetId === 'ps2'
                        ? 'Back Phillips Head Screws'
                        : presetId === 'beyond'
                          ? 'CNC Torx Corner Screws'
                          : 'Corner Steel Rivets'
                    }
                    description="3D machined physical fasteners"
                    checked={material.showRivets}
                    onChange={(showRivets) => onUpdateMaterial({ showRivets })}
                  />
                )}
              </div>
            )}
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 2: DESIGNER ARTWORK UPLOAD + CARD CONTENT                   */}
        {/* =============================================================== */}
        {activeTab === 'content' && presetId === 'ps2' && (
          <>
            {/* Live Availability Status LED Lamp Control (Green = Available, Red = Not Available) */}
            <div className="space-y-3 rounded-xl border border-white/[0.11] bg-white/[0.03] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        cardData.ps2.availabilityStatus !== 'unavailable'
                          ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                          : 'bg-rose-500 shadow-[0_0_10px_#f43f5e]'
                      }`}
                    />
                    Availability Status Lamp
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Glowing 3D LED indicator (Green = Avail · Red = Not)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updatePs2({ availabilityStatus: 'available' })}
                  className={`flex items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition ${
                    cardData.ps2.availabilityStatus !== 'unavailable'
                      ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-100 shadow-[0_0_18px_rgba(16,185,129,0.22)]'
                      : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
                  Available
                </button>
                <button
                  type="button"
                  onClick={() => updatePs2({ availabilityStatus: 'unavailable' })}
                  className={`flex items-center justify-center gap-2 rounded-lg border py-2 text-xs font-semibold transition ${
                    cardData.ps2.availabilityStatus === 'unavailable'
                      ? 'border-rose-400/70 bg-rose-500/20 text-rose-100 shadow-[0_0_18px_rgba(244,63,94,0.25)]'
                      : 'border-white/[0.07] bg-white/[0.02] text-zinc-400 hover:border-white/15 hover:text-zinc-200'
                  }`}
                >
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
                  Not Available
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updatePs2({ showFrontStatusLamp: !cardData.ps2.showFrontStatusLamp })
                  }
                  className={`rounded-lg border px-2 py-1.5 text-[10.5px] font-medium transition ${
                    cardData.ps2.showFrontStatusLamp
                      ? 'border-white/50 bg-white/12 text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Front Header: {cardData.ps2.showFrontStatusLamp ? 'Lamp ON' : 'Classic'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updatePs2({ showBackStatusLamp: !cardData.ps2.showBackStatusLamp })
                  }
                  className={`rounded-lg border px-2 py-1.5 text-[10.5px] font-medium transition ${
                    cardData.ps2.showBackStatusLamp
                      ? 'border-white/50 bg-white/12 text-white'
                      : 'border-white/[0.06] bg-white/[0.02] text-zinc-500 hover:text-zinc-300'
                  }`}
                >
                  Back Sticker: {cardData.ps2.showBackStatusLamp ? 'Lamp ON' : 'CE/N1158'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Green Label</span>
                  <input
                    type="text"
                    value={cardData.ps2.availableLabel}
                    placeholder="AVAILABLE"
                    onChange={(e) => updatePs2({ availableLabel: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-100 outline-none focus:border-emerald-400/50"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Red Label</span>
                  <input
                    type="text"
                    value={cardData.ps2.unavailableLabel}
                    placeholder="NOT AVAILABLE"
                    onChange={(e) => updatePs2({ unavailableLabel: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-[11px] text-zinc-100 outline-none focus:border-rose-400/50"
                  />
                </label>
              </div>
            </div>

            {/* PS2 Dedicated 2:1 Replaceable Sticker Bays */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.1] bg-white/[0.03] p-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-white">
                    <Sticker className="h-3.5 w-3.5" />
                    PS2 Sticker Bays
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    Replace front & back label decals
                  </div>
                </div>
                <span className="rounded-md border border-blue-400/30 bg-blue-500/15 px-2 py-0.5 font-mono-tech text-[9.5px] font-semibold text-blue-200">
                  RATIO 2:1 · 1200×600
                </span>
              </div>

              <input
                ref={ps2FrontStickerRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml,image/gif,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={handlePs2FrontStickerFile}
              />
              <input
                ref={ps2BackStickerRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => handlePs2ImageFile(e, 'backStickerUrl')}
              />

              <div className="grid grid-cols-2 gap-2">
                {/* Front Sticker 2:1 (Supports PNG/JPG/SVG + Animated GIF + MP4/WebM!) */}
                <div className="relative overflow-hidden rounded-lg border border-dashed border-white/15 bg-black/35 p-2">
                  {cardData.ps2.frontStickerUrl ? (
                    <div className="space-y-1.5">
                      <div className="relative aspect-[2/1] w-full overflow-hidden rounded bg-zinc-900">
                        {cardData.ps2.frontStickerMediaType === 'video' ? (
                          <video
                            src={cardData.ps2.frontStickerUrl}
                            autoPlay
                            loop
                            muted
                            playsInline
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <img
                            src={cardData.ps2.frontStickerUrl}
                            alt="Front PS2 sticker"
                            className="h-full w-full object-cover"
                          />
                        )}
                        {cardData.ps2.frontStickerMediaType !== 'image' && (
                          <span className="absolute top-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono-tech text-[8px] font-semibold uppercase text-emerald-300 backdrop-blur-sm">
                            {cardData.ps2.frontStickerMediaType === 'video' ? 'MP4' : 'GIF'}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-medium text-zinc-200">Front 2:1</span>
                        <div className="flex items-center gap-0.5">
                          {cardData.ps2.frontStickerMediaType !== 'image' && (
                            <button
                              type="button"
                              onClick={() =>
                                updatePs2({
                                  frontStickerPlaying: !cardData.ps2.frontStickerPlaying,
                                })
                              }
                              className="rounded p-1 text-zinc-300 transition hover:bg-white/10 hover:text-white"
                              title={cardData.ps2.frontStickerPlaying ? 'Pause' : 'Play'}
                            >
                              {cardData.ps2.frontStickerPlaying ? (
                                <Pause className="h-3 w-3" />
                              ) : (
                                <Play className="h-3 w-3" />
                              )}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleRemovePs2FrontSticker}
                            className="rounded p-1 text-red-400 transition hover:bg-red-500/15"
                            title="Remove front sticker"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => ps2FrontStickerRef.current?.click()}
                      className="flex h-[74px] w-full flex-col items-center justify-center gap-1 text-zinc-400 transition hover:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-medium">Front Sticker</span>
                      <span className="font-mono-tech text-[8.5px] text-zinc-500">
                        2:1 · IMG / GIF / MP4
                      </span>
                    </button>
                  )}
                </div>

                {/* Back Sticker 2:1 */}
                <div className="relative overflow-hidden rounded-lg border border-dashed border-white/15 bg-black/35 p-2">
                  {cardData.ps2.backStickerUrl ? (
                    <div className="space-y-1.5">
                      <div className="aspect-[2/1] w-full overflow-hidden rounded bg-zinc-900">
                        <img
                          src={cardData.ps2.backStickerUrl}
                          alt="Back PS2 sticker"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-zinc-200">Back 2:1</span>
                        <button
                          type="button"
                          onClick={() => updatePs2({ backStickerUrl: null })}
                          className="rounded p-1 text-red-400 transition hover:bg-red-500/15"
                          title="Remove back sticker"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => ps2BackStickerRef.current?.click()}
                      className="flex h-[74px] w-full flex-col items-center justify-center gap-1 text-zinc-400 transition hover:text-white"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      <span className="text-[11px] font-medium">Back Sticker</span>
                      <span className="font-mono-tech text-[9px] text-zinc-500">2:1 · PNG/JPG</span>
                    </button>
                  )}
                </div>
              </div>

              <ToggleRow
                label="Glossy Vinyl Sticker Finish"
                description="High-gloss laminated decal vs matte print"
                checked={cardData.ps2.stickerGlossy}
                onChange={(stickerGlossy) => updatePs2({ stickerGlossy })}
              />

              {!cardData.ps2.frontStickerUrl && (
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">
                    Front Sticker Text (optional when blank)
                  </span>
                  <input
                    type="text"
                    value={cardData.ps2.frontStickerCaption}
                    placeholder="e.g. SAVE DATA // VOL. 01"
                    onChange={(e) => updatePs2({ frontStickerCaption: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none focus:border-white/35"
                  />
                </label>
              )}
            </div>

            {/* PS2 All 4 Logo Slots (Independent Hide + SVG/PNG Replace!) */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
                  Logo Slots (Hide or Replace SVG)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const anyVisible =
                      cardData.ps2.showTopLogo ||
                      cardData.ps2.showMiddleLogo ||
                      cardData.ps2.showBottomLogo ||
                      cardData.ps2.showBackLogos;
                    updatePs2({
                      showTopLogo: !anyVisible,
                      showMiddleLogo: !anyVisible,
                      showBottomLogo: !anyVisible,
                      showBackLogos: !anyVisible,
                    });
                  }}
                  className="text-[10px] font-medium text-zinc-400 transition hover:text-white"
                >
                  {cardData.ps2.showTopLogo ||
                  cardData.ps2.showMiddleLogo ||
                  cardData.ps2.showBottomLogo ||
                  cardData.ps2.showBackLogos
                    ? 'Hide All'
                    : 'Show All'}
                </button>
              </div>

              <input
                ref={ps2TopLogoRef}
                type="file"
                accept="image/svg+xml,image/png,image/webp"
                className="hidden"
                onChange={(e) => handlePs2ImageFile(e, 'topLogoUrl')}
              />
              <input
                ref={ps2MidLogoRef}
                type="file"
                accept="image/svg+xml,image/png,image/webp"
                className="hidden"
                onChange={(e) => handlePs2ImageFile(e, 'middleLogoUrl')}
              />
              <input
                ref={ps2BotLogoRef}
                type="file"
                accept="image/svg+xml,image/png,image/webp"
                className="hidden"
                onChange={(e) => handlePs2ImageFile(e, 'bottomLogoUrl')}
              />
              <input
                ref={ps2BackLogoRef}
                type="file"
                accept="image/svg+xml,image/png,image/webp"
                className="hidden"
                onChange={(e) => handlePs2ImageFile(e, 'backLogoUrl')}
              />

              {(
                [
                  {
                    label: 'Top-Left Emblem',
                    sub: 'Default: PS Icon',
                    showKey: 'showTopLogo' as const,
                    urlKey: 'topLogoUrl' as const,
                    ref: ps2TopLogoRef,
                  },
                  {
                    label: 'Middle Badge',
                    sub: 'Default: MAGICGATE',
                    showKey: 'showMiddleLogo' as const,
                    urlKey: 'middleLogoUrl' as const,
                    ref: ps2MidLogoRef,
                  },
                  {
                    label: 'Bottom Wordmark',
                    sub: 'Default: SONY',
                    showKey: 'showBottomLogo' as const,
                    urlKey: 'bottomLogoUrl' as const,
                    ref: ps2BotLogoRef,
                  },
                  {
                    label: 'Back Compliance Mark',
                    sub: 'Default: CE + N1158',
                    showKey: 'showBackLogos' as const,
                    urlKey: 'backLogoUrl' as const,
                    ref: ps2BackLogoRef,
                  },
                ] as const
              ).map(({ label, sub, showKey, urlKey, ref }) => {
                const visible = cardData.ps2[showKey];
                const url = cardData.ps2[urlKey];
                return (
                  <div
                    key={showKey}
                    className="space-y-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-2.5 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updatePs2({ [showKey]: !visible })}
                          title={visible ? `Hide ${label}` : `Show ${label}`}
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border transition ${
                            visible
                              ? 'border-white/25 bg-white/10 text-white'
                              : 'border-white/[0.06] bg-zinc-900 text-zinc-600'
                          }`}
                        >
                          {visible ? (
                            <Eye className="h-3.5 w-3.5" />
                          ) : (
                            <EyeOff className="h-3.5 w-3.5" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <div
                            className={`truncate text-[11px] font-medium ${
                              visible ? 'text-zinc-200' : 'text-zinc-500 line-through'
                            }`}
                          >
                            {label}
                          </div>
                          <div className="truncate text-[9.5px] text-zinc-500">
                            {url ? 'Custom SVG / PNG active' : sub}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        {url ? (
                          <>
                            <div className="flex h-6 w-6 items-center justify-center rounded border border-white/15 bg-zinc-900 p-0.5">
                              <img
                                src={url}
                                alt={label}
                                className="max-h-full max-w-full object-contain"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => updatePs2({ [urlKey]: null })}
                              title="Reset to default"
                              className="rounded-md border border-red-500/25 bg-red-500/10 p-1.5 text-red-300 transition hover:bg-red-500/20"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => ref.current?.click()}
                            className="flex items-center gap-1 rounded-md border border-white/12 bg-white/[0.06] px-2 py-1 text-[10px] font-medium text-zinc-200 transition hover:bg-white/[0.14]"
                          >
                            <Upload className="h-2.5 w-2.5" />
                            SVG
                          </button>
                        )}
                      </div>
                    </div>

                    {showKey === 'showBottomLogo' && visible && (
                      <div className="border-t border-white/[0.06] pt-2">
                        <SliderRow
                          label="Bottom Logo Size"
                          value={cardData.ps2.bottomLogoScale ?? 1}
                          min={0.4}
                          max={2.2}
                          step={0.05}
                          unit="×"
                          onChange={(bottomLogoScale) => updatePs2({ bottomLogoScale })}
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* PS2 All Editable Front Texts */}
            <div className="space-y-2.5">
              <SectionLabel>Front Typography</SectionLabel>
              {(
                [
                  { key: 'headerTitle', label: 'Top Header Title', placeholder: 'PlayStation 2' },
                  { key: 'capacity', label: 'Hero Capacity / Headline', placeholder: '8MB' },
                  { key: 'subtitle', label: 'Center Subtitle', placeholder: 'MEMORY CARD' },
                  { key: 'bottomText', label: 'Bottom Brand Text (when no SVG)', placeholder: 'SONY' },
                ] as const
              ).map(({ key, label, placeholder }) => (
                <label key={key} className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">{label}</span>
                  <input
                    type="text"
                    value={cardData.ps2[key]}
                    placeholder={placeholder}
                    onChange={(e) => updatePs2({ [key]: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-white/35 focus:bg-white/[0.05]"
                  />
                </label>
              ))}
            </div>

            {/* PS2 All Editable Back Texts */}
            <div className="space-y-2.5">
              <SectionLabel>Back Shell & Compliance Texts</SectionLabel>
              {(
                [
                  { key: 'backHeading', label: 'Upper Box Heading', placeholder: 'MEMORY CARD' },
                  {
                    key: 'backCompany',
                    label: 'Company / Studio Name',
                    placeholder: 'Sony Computer Entertainment Inc.',
                  },
                  {
                    key: 'backModel',
                    label: 'Model & Origin Line',
                    placeholder: 'SCPH-10020   MADE IN JAPAN',
                  },
                  { key: 'backStickerDate', label: 'Back Sticker Date Code', placeholder: '06-02' },
                  { key: 'backStickerSerial', label: 'Back Sticker Serial ID', placeholder: 'N1158' },
                ] as const
              ).map(({ key, label, placeholder }) => (
                <label key={key} className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">{label}</span>
                  <input
                    type="text"
                    value={cardData.ps2[key]}
                    placeholder={placeholder}
                    onChange={(e) => updatePs2({ [key]: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-1.5 text-xs text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-white/35 focus:bg-white/[0.05]"
                  />
                </label>
              ))}

              <label className="block space-y-1">
                <span className="text-[11px] text-zinc-400">Back Sticker Fine Print</span>
                <textarea
                  rows={3}
                  value={cardData.ps2.backStickerCopy}
                  onChange={(e) => updatePs2({ backStickerCopy: e.target.value })}
                  className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[11px] leading-relaxed text-zinc-100 outline-none transition focus:border-white/35 focus:bg-white/[0.05]"
                />
              </label>
            </div>
          </>
        )}

        {activeTab === 'content' && presetId !== 'ps2' && (
          <>
            {/* Full Figma / Illustrator Custom Front & Back Card Artwork */}
            <div className="space-y-2.5 rounded-xl border border-white/[0.09] bg-white/[0.025] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-100">
                    <ImagePlus className="h-3.5 w-3.5 text-white" />
                    Custom Card Artwork
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    Drop Figma / Illustrator PNG/SVG for Front & Back
                  </div>
                </div>
              </div>

              <input
                ref={frontArtInputRef}
                type="file"
                accept="image/png,image/svg+xml,image/webp,image/jpeg"
                className="hidden"
                onChange={(e) => handleImageFile(e, 'customFrontArtworkUrl')}
              />
              <input
                ref={backArtInputRef}
                type="file"
                accept="image/png,image/svg+xml,image/webp,image/jpeg"
                className="hidden"
                onChange={(e) => handleImageFile(e, 'customBackArtworkUrl')}
              />

              <div className="grid grid-cols-2 gap-2">
                {/* Front Art Slot */}
                <div className="relative overflow-hidden rounded-lg border border-dashed border-white/15 bg-black/30 p-2">
                  {cardData.customFrontArtworkUrl ? (
                    <div className="space-y-1.5">
                      <div className="flex h-16 w-full items-center justify-center overflow-hidden rounded bg-zinc-900">
                        <img
                          src={cardData.customFrontArtworkUrl}
                          alt="Front custom design"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-zinc-300">Front</span>
                        <button
                          type="button"
                          onClick={() => onUpdateData({ customFrontArtworkUrl: null })}
                          className="rounded p-1 text-red-400 transition hover:bg-red-500/15"
                          title="Remove front artwork"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => frontArtInputRef.current?.click()}
                      className="flex h-20 w-full flex-col items-center justify-center gap-1 text-zinc-400 transition hover:text-white"
                    >
                      <Upload className="h-4 w-4" />
                      <span className="text-[11px] font-medium">Front Face</span>
                      <span className="text-[9px] text-zinc-500">PNG / SVG</span>
                    </button>
                  )}
                </div>

                {/* Back Art Slot */}
                <div className="relative overflow-hidden rounded-lg border border-dashed border-white/15 bg-black/30 p-2">
                  {cardData.customBackArtworkUrl ? (
                    <div className="space-y-1.5">
                      <div className="flex h-16 w-full items-center justify-center overflow-hidden rounded bg-zinc-900">
                        <img
                          src={cardData.customBackArtworkUrl}
                          alt="Back custom design"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-medium text-zinc-300">Back</span>
                        <button
                          type="button"
                          onClick={() => onUpdateData({ customBackArtworkUrl: null })}
                          className="rounded p-1 text-red-400 transition hover:bg-red-500/15"
                          title="Remove back artwork"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => backArtInputRef.current?.click()}
                      className="flex h-20 w-full flex-col items-center justify-center gap-1 text-zinc-400 transition hover:text-white"
                    >
                      <Upload className="h-4 w-4" />
                      <span className="text-[11px] font-medium">Back Face</span>
                      <span className="text-[9px] text-zinc-500">PNG / SVG</span>
                    </button>
                  )}
                </div>
              </div>

              {hasCustomArtwork && (
                <div className="space-y-2 border-t border-white/[0.06] pt-2.5">
                  <ToggleRow
                    label="Auto Foil & Emboss Relief"
                    description="Extracts 3D normal & spot-UV mask from artwork"
                    checked={cardData.autoEmbossArtwork}
                    onChange={(autoEmbossArtwork) => onUpdateData({ autoEmbossArtwork })}
                  />
                  {cardData.autoEmbossArtwork && (
                    <ToggleRow
                      label="Invert Relief (Deboss / Stamp)"
                      description="Flip between raised foil and recessed stamp"
                      checked={cardData.invertArtworkEmboss}
                      onChange={(invertArtworkEmboss) =>
                        onUpdateData({ invertArtworkEmboss })
                      }
                    />
                  )}
                </div>
              )}
            </div>

            {/* Custom Emblem / Logo Upload */}
            <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-zinc-200">
                    {presetId === 'a24'
                      ? 'Custom Opal Window Image'
                      : 'Custom Logo / Emblem'}
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    {presetId === 'a24'
                      ? 'Replaces opal inside die-cut inlay window'
                      : 'Auto-embossed on metal or 3D coin (PNG/SVG)'}
                  </div>
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/png,image/svg+xml,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => handleImageFile(e, 'customLogoUrl')}
                />
                {cardData.customLogoUrl ? (
                  <button
                    type="button"
                    onClick={() => onUpdateData({ customLogoUrl: null })}
                    className="flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-[11px] font-medium text-red-300 transition hover:bg-red-500/20"
                  >
                    <Trash2 className="h-3 w-3" />
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.07] px-2.5 py-1.5 text-[11px] font-medium text-zinc-100 transition hover:bg-white/[0.14]"
                  >
                    <Upload className="h-3 w-3" />
                    Upload
                  </button>
                )}
              </div>

              {cardData.customLogoUrl && (
                <div className="mt-3 space-y-2.5 border-t border-white/[0.06] pt-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/10 bg-zinc-900 p-1.5">
                      <img
                        src={cardData.customLogoUrl}
                        alt="Custom mark preview"
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="flex-1">
                      <SliderRow
                        label="Logo Scale"
                        value={cardData.logoScale}
                        min={0.4}
                        max={1.6}
                        step={0.05}
                        unit="×"
                        onChange={(logoScale) => onUpdateData({ logoScale })}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <SectionLabel>Identity Typography ({activePreset.name})</SectionLabel>

              {(
                [
                  { key: 'brand', label: 'Primary Brand / Wordmark', placeholder: 'quantum' },
                  { key: 'name', label: 'Holder Name / Specimen', placeholder: 'R. PRATAMA' },
                  { key: 'role', label: 'Role / Primary Line', placeholder: 'CREATIVE DIRECTOR' },
                  { key: 'tagline', label: 'Tagline / Milestone', placeholder: 'SPATIAL DESIGN' },
                  { key: 'badgeNumber', label: 'Issue / Monogram / Date', placeholder: '07.' },
                  { key: 'email', label: 'Email', placeholder: 'hello@studio.com' },
                  { key: 'phone', label: 'Phone / Spec / Handle', placeholder: '@studio' },
                  { key: 'website', label: 'Website', placeholder: 'studio.com' },
                  { key: 'location', label: 'Location / Address', placeholder: 'JAKARTA / SG' },
                ] as const
              ).map(({ key, label, placeholder }) => (
                <label key={key} className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">{label}</span>
                  <input
                    type="text"
                    value={cardData[key]}
                    placeholder={placeholder}
                    onChange={(e) => onUpdateData({ [key]: e.target.value })}
                    className="w-full rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs text-zinc-100 placeholder-zinc-600 outline-none transition focus:border-white/35 focus:bg-white/[0.05]"
                  />
                </label>
              ))}

              {presetId === 'beyond' && (
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">Editorial Description</span>
                  <textarea
                    rows={4}
                    value={cardData.description}
                    onChange={(e) => onUpdateData({ description: e.target.value })}
                    className="w-full resize-none rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-xs leading-relaxed text-zinc-100 outline-none transition focus:border-white/35 focus:bg-white/[0.05]"
                  />
                </label>
              )}
            </div>
          </>
        )}

        {/* =============================================================== */}
        {/* TAB 3: STUDIO LIGHTING & ENVIRONMENT                            */}
        {/* =============================================================== */}
        {activeTab === 'lighting' && (
          <>
            <div>
              <SectionLabel>Studio Lighting Presets</SectionLabel>
              <div className="space-y-1.5">
                {LIGHTING_LIST.map((lp) => {
                  const active = lighting.preset === lp.id;
                  return (
                    <button
                      key={lp.id}
                      type="button"
                      onClick={() => onSelectLightingPreset(lp.id)}
                      className={`flex w-full items-center gap-3 rounded-xl border p-2.5 text-left transition ${
                        active
                          ? 'border-white/65 bg-white/[0.09]'
                          : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.04]'
                      }`}
                    >
                      <div
                        className="h-9 w-9 shrink-0 rounded-lg border border-white/15 shadow-inner"
                        style={{ background: lp.swatch }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-zinc-100">{lp.name}</span>
                          {active && <Sparkles className="h-3 w-3 text-white" />}
                        </div>
                        <p className="truncate text-[10px] text-zinc-500">{lp.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3">
              <SectionLabel>Interactive Light Sweep</SectionLabel>

              <InteractiveLightPad
                angle={lighting.lightAngle}
                elevation={lighting.lightElevation}
                keyColor={lighting.keyColor}
                onChange={(lightAngle, lightElevation) =>
                  onUpdateLighting({ lightAngle, lightElevation })
                }
              />

              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-[10px] text-zinc-400">
                Tip: Hold <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono-tech text-zinc-200">Shift</kbd> + drag anywhere on the 3D canvas to rotate the studio lighting directly.
              </div>

              <ToggleRow
                label="Animated Specular Sweep"
                description="Continuously glides reflections over brushed metal"
                checked={lighting.sweepAnimate}
                onChange={(sweepAnimate) => onUpdateLighting({ sweepAnimate })}
              />

              {lighting.sweepAnimate && (
                <SliderRow
                  label="Sweep Velocity"
                  value={lighting.sweepSpeed}
                  min={0.1}
                  max={1.5}
                  step={0.05}
                  unit="×"
                  onChange={(sweepSpeed) => onUpdateLighting({ sweepSpeed })}
                />
              )}
            </div>

            <div className="space-y-3">
              <SectionLabel>Intensity & Post Optics</SectionLabel>

              <SliderRow
                label="Key Light Intensity"
                value={lighting.keyIntensity}
                min={0.2}
                max={5.0}
                step={0.1}
                decimals={1}
                onChange={(keyIntensity) => onUpdateLighting({ keyIntensity })}
              />
              <SliderRow
                label="Rim Edge Separation"
                value={lighting.rimIntensity}
                min={0}
                max={5.0}
                step={0.1}
                decimals={1}
                onChange={(rimIntensity) => onUpdateLighting({ rimIntensity })}
              />
              <SliderRow
                label="HDR Softbox Reflection"
                value={lighting.envIntensity}
                min={0.2}
                max={2.8}
                step={0.05}
                onChange={(envIntensity) => onUpdateLighting({ envIntensity })}
              />
              <SliderRow
                label="Specular Metal Bloom"
                value={lighting.bloomStrength}
                min={0}
                max={0.85}
                step={0.02}
                onChange={(bloomStrength) => onUpdateLighting({ bloomStrength })}
              />
              <SliderRow
                label="Camera Exposure"
                value={lighting.exposure}
                min={0.6}
                max={1.8}
                step={0.04}
                onChange={(exposure) => onUpdateLighting({ exposure })}
              />
            </div>

            <div className="space-y-3">
              <SectionLabel>Light Tint & Cyclorama</SectionLabel>

              <ColorRow
                label="Key Light Color"
                value={lighting.keyColor}
                onChange={(keyColor) => onUpdateLighting({ keyColor })}
              />
              <ColorRow
                label="Rim Light Color"
                value={lighting.rimColor}
                onChange={(rimColor) => onUpdateLighting({ rimColor })}
              />
              <ColorRow
                label="Studio Backdrop"
                value={lighting.backgroundColor}
                swatches={BACKDROP_SWATCHES}
                onChange={(backgroundColor) => onUpdateLighting({ backgroundColor })}
              />
              <ToggleRow
                label="Radial Studio Vignette"
                description="Soft studio spotlight falloff on backdrop"
                checked={lighting.bgGradient}
                onChange={(bgGradient) => onUpdateLighting({ bgGradient })}
              />
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
