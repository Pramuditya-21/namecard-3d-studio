import React, { useRef } from 'react';

export function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 pt-1 pb-2">
      <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
        {children}
      </span>
      <div className="h-px flex-1 bg-white/[0.06]" />
    </div>
  );
}

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  decimals?: number;
  onChange: (val: number) => void;
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit = '',
  decimals = 2,
  onChange,
}: SliderRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-zinc-400">{label}</span>
        <span className="font-mono-tech text-zinc-200">
          {value.toFixed(decimals)}
          {unit}
        </span>
      </div>
      <input
        type="range"
        className="studio-slider"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}

export function ToggleRow({ label, description, checked, onChange }: ToggleRowProps) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-3 py-2 text-left transition hover:border-white/[0.12] hover:bg-white/[0.04]"
    >
      <div>
        <div className="text-xs font-medium text-zinc-200">{label}</div>
        {description && <div className="text-[10px] text-zinc-500">{description}</div>}
      </div>
      <div
        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-white' : 'bg-zinc-800'
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full transition-transform ${
            checked ? 'translate-x-4 bg-zinc-950' : 'translate-x-0 bg-zinc-400'
          }`}
        />
      </div>
    </button>
  );
}

interface ColorRowProps {
  label: string;
  value: string;
  swatches?: string[];
  onChange: (hex: string) => void;
}

export function ColorRow({ label, value, swatches, onChange }: ColorRowProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-zinc-400">{label}</span>
        <div className="flex items-center gap-2">
          <span className="font-mono-tech text-[10px] uppercase text-zinc-500">{value}</span>
          <label className="relative h-5 w-5 cursor-pointer overflow-hidden rounded-full border border-white/20 shadow-inner">
            <span
              className="block h-full w-full"
              style={{ backgroundColor: value }}
            />
            <input
              type="color"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
          </label>
        </div>
      </div>
      {swatches && swatches.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {swatches.map((hex) => {
            const active = hex.toLowerCase() === value.toLowerCase();
            return (
              <button
                key={hex}
                type="button"
                onClick={() => onChange(hex)}
                title={hex}
                className={`h-5 w-5 rounded-full border transition ${
                  active
                    ? 'scale-110 border-white ring-2 ring-white/30'
                    : 'border-white/15 hover:scale-105 hover:border-white/40'
                }`}
                style={{ backgroundColor: hex }}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

interface InteractiveLightPadProps {
  angle: number; // 0..360
  elevation: number; // 5..85
  keyColor: string;
  onChange: (angle: number, elevation: number) => void;
}

/**
 * Interactive 2D polar light-aiming pad: drag the glowing handle to sweep
 * studio softboxes & key lights across the metallic card surface in real time.
 */
export function InteractiveLightPad({
  angle,
  elevation,
  keyColor,
  onChange,
}: InteractiveLightPadProps) {
  const padRef = useRef<HTMLDivElement>(null);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const maxR = rect.width / 2 - 10;
    const dist = Math.min(maxR, Math.hypot(dx, dy));

    // Angle in degrees (0 = top/front, clockwise)
    let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    if (deg < 0) deg += 360;

    // Distance from center maps inversely to elevation (center = high 85°, edge = grazing 8°)
    const normR = dist / maxR;
    const elev = Math.round(85 - normR * 77);
    onChange(Math.round(deg), Math.max(8, Math.min(85, elev)));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromPointer(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updateFromPointer(e.clientX, e.clientY);
  };

  const rad = (angle * Math.PI) / 180;
  const normR = (85 - elevation) / 77;
  const px = 50 + Math.sin(rad) * normR * 42;
  const py = 50 - Math.cos(rad) * normR * 42;

  return (
    <div className="flex items-center gap-3.5 rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
      <div
        ref={padRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        className="relative h-24 w-24 shrink-0 cursor-crosshair select-none rounded-full border border-white/15 bg-radial from-white/[0.08] via-zinc-950/90 to-black shadow-inner"
      >
        {/* Concentric elevation rings */}
        <div className="pointer-events-none absolute inset-3 rounded-full border border-dashed border-white/[0.08]" />
        <div className="pointer-events-none absolute inset-7 rounded-full border border-white/[0.07]" />
        {/* Crosshair */}
        <div className="pointer-events-none absolute inset-y-2 left-1/2 w-px -translate-x-1/2 bg-white/[0.06]" />
        <div className="pointer-events-none absolute inset-x-2 top-1/2 h-px -translate-y-1/2 bg-white/[0.06]" />

        {/* Center card indicator */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 h-2.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-[2px] border border-white/30 bg-white/10" />

        {/* Draggable studio key light orb */}
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-zinc-950 shadow-[0_0_14px_rgba(255,255,255,0.85)]"
          style={{
            left: `${px}%`,
            top: `${py}%`,
            backgroundColor: keyColor,
          }}
        />
      </div>

      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="text-xs font-medium text-zinc-200">Studio Softbox Rig</div>
        <p className="text-[10px] leading-relaxed text-zinc-500">
          Drag the light orb to sweep specular reflections across the metal & deboss edges.
        </p>
        <div className="flex gap-3 pt-0.5 font-mono-tech text-[10px] text-zinc-400">
          <span>AZ {angle}°</span>
          <span>EL {elevation}°</span>
        </div>
      </div>
    </div>
  );
}
