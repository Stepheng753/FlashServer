export interface Rgb { r: number; g: number; b: number }
export interface Hsv { h: number; s: number; v: number }

export function hsvToRgb(h: number, s: number, v: number): Rgb {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let rgb: [number, number, number];
  if (h >= 0 && h < 60) rgb = [c, x, 0];
  else if (h >= 60 && h < 120) rgb = [x, c, 0];
  else if (h >= 120 && h < 180) rgb = [0, c, x];
  else if (h >= 180 && h < 240) rgb = [0, x, c];
  else if (h >= 240 && h < 300) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  return { r: Math.round((rgb[0] + m) * 255), g: Math.round((rgb[1] + m) * 255), b: Math.round((rgb[2] + m) * 255) };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const part = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

/** Accepts 3 or 6 digit hex with or without '#'. */
export function hexToRgb(value: string): Rgb | null {
  let hex = value.trim().replace(/^#/, '');
  if (!/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex)) return null;
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  const num = parseInt(hex, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const [r1, g1, b1] = [r / 255, g / 255, b / 255];
  const max = Math.max(r1, g1, b1);
  const d = max - Math.min(r1, g1, b1);
  let h = 0;
  if (d !== 0) {
    if (max === r1) h = (g1 - b1) / d + (g1 < b1 ? 6 : 0);
    else if (max === g1) h = (b1 - r1) / d + 2;
    else h = (r1 - g1) / d + 4;
    h *= 60;
  }
  return { h: (h + 360) % 360, s: max === 0 ? 0 : d / max, v: max };
}

export function rgbToCmyk({ r, g, b }: Rgb): { c: number; m: number; y: number; k: number } {
  const [r1, g1, b1] = [r / 255, g / 255, b / 255];
  const k = 1 - Math.max(r1, g1, b1);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  const part = (n: number) => Math.round(((1 - n - k) / (1 - k)) * 100);
  return { c: part(r1), m: part(g1), y: part(b1), k: Math.round(k * 100) };
}
