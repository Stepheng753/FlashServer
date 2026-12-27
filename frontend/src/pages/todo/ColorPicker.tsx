import { useState, type PointerEvent } from 'react';
import { hexToRgb, hsvToRgb, rgbToCmyk, rgbToHex, rgbToHsv, type Hsv } from '../../lib/color';
import { PRESET_COLORS } from './types';

export interface PickedColor { hex: string; hsv: Hsv }

export function pickedFromHex(value: string): PickedColor | null {
  const rgb = hexToRgb(value);
  return rgb ? { hex: rgbToHex(rgb), hsv: rgbToHsv(rgb) } : null;
}

function pickedFromHsv(hsv: Hsv): PickedColor {
  return { hex: rgbToHex(hsvToRgb(hsv.h, hsv.s, hsv.v)), hsv };
}

/** Pointer capture drag: calls `onMove` with the 0..1 position inside the element. */
function dragHandlers(onMove: (x: number, y: number) => void) {
  const report = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    onMove(clamp((e.clientX - rect.left) / rect.width), clamp((e.clientY - rect.top) / rect.height));
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture?.(e.pointerId);
      report(e);
    },
    onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) report(e);
    },
  };
}

export function ColorPicker({ color, onChange, onToast }: { color: PickedColor; onChange: (c: PickedColor) => void; onToast: (m: string) => void }) {
  const [advanced, setAdvanced] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const { hsv, hex } = color;
  const rgb = hsvToRgb(hsv.h, hsv.s, hsv.v);
  const cmyk = rgbToCmyk(rgb);
  const percent = (n: number) => `${Math.min(100, Math.max(0, n * 100))}%`;
  const hue = `hsl(${hsv.h}, 100%, 50%)`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopied(true);
      onToast(`Copied ${hex} to clipboard`);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      onToast(`Color: ${hex}`);
    }
  };

  return (
    <div className="form-group">
      <div className="color-header-row">
        <label className="form-label" style={{ marginBottom: 0 }}>Category Color</label>
        <button type="button" className={`btn-advanced-toggle${advanced ? ' active' : ''}`} title="Open custom Google-style color picker" onClick={() => setAdvanced(!advanced)}>
          <span>🎨</span>
          <span>{advanced ? 'Presets' : 'Advanced'}</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="6 9 12 15 18 9" /></svg>
        </button>
      </div>
      <div className="color-picker-container">
        {!advanced && (
          <div>
            <div className="color-swatches">
              {PRESET_COLORS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`color-swatch ${preset.toLowerCase() === hex.toLowerCase() ? 'active' : ''}`}
                  style={{ backgroundColor: preset }}
                  title={preset}
                  onClick={() => onChange(pickedFromHex(preset)!)}
                />
              ))}
            </div>
          </div>
        )}
        {advanced && (
          <div className="g-color-picker-card" style={{ display: 'flex' }}>
            <div className="g-picker-topbar">
              <span>Color picker</span>
              <span className="g-picker-subtitle">Drag to fine-tune</span>
            </div>
            <div className="g-visual-area">
              <div className="g-current-swatch" title="Active color preview" style={{ backgroundColor: hex }} />
              <div
                className="g-gradient-surface"
                title="Click or drag to pick saturation & brightness"
                style={{ backgroundColor: hue }}
                {...dragHandlers((x, y) => onChange(pickedFromHsv({ h: hsv.h, s: x, v: 1 - y })))}
              >
                <div className="g-surface-handle" style={{ left: percent(hsv.s), top: percent(1 - hsv.v) }} />
              </div>
            </div>
            <div className="g-hue-slider" title="Click or drag to adjust hue" {...dragHandlers((x) => onChange(pickedFromHsv({ ...hsv, h: Math.min(359.9, x * 360) })))}>
              <div className="g-hue-handle" style={{ left: percent(hsv.h / 360), backgroundColor: hue }} />
            </div>
            <div className="g-hex-box">
              <span className="g-hex-tag">HEX</span>
              <input
                type="text"
                className="g-hex-input"
                maxLength={7}
                spellCheck={false}
                title="Direct Hex code entry"
                value={draft ?? hex}
                onChange={(e) => {
                  setDraft(e.target.value);
                  const next = pickedFromHex(e.target.value);
                  if (next) onChange(next);
                }}
                onBlur={() => setDraft(null)}
              />
              <button type="button" className="g-copy-btn" title="Copy HEX to clipboard" onClick={() => void copy()}>
                {copied ? (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2.5"><polyline points="20 6 9 17 4 12" /></svg>
                ) : (
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
            </div>
            <div className="g-values-grid">
              <div className="g-val-chip" title="Red, Green, Blue">
                <div className="g-val-label">RGB</div>
                <div className="g-val-data">{rgb.r}, {rgb.g}, {rgb.b}</div>
              </div>
              <div className="g-val-chip" title="Cyan, Magenta, Yellow, Key">
                <div className="g-val-label">CMYK</div>
                <div className="g-val-data">{cmyk.c}%, {cmyk.m}%, {cmyk.y}%, {cmyk.k}%</div>
              </div>
              <div className="g-val-chip" title="Hue, Saturation, Value">
                <div className="g-val-label">HSV</div>
                <div className="g-val-data">{Math.round(hsv.h)}°, {Math.round(hsv.s * 100)}%, {Math.round(hsv.v * 100)}%</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
