/**
 * An Ambilight-style glow for the Dex card page's phone hero (kai
 * 2026-11-29): the card's own art, shrunk to a tiny grid of colours, then
 * drawn big and blurred behind the card, so the light follows the image
 * (sea above sand on a Squirtle, flame beside shadow on a Charizard) instead
 * of a flat two-colour gradient.
 *
 * - Read from the same image URL the hero draws (same width), so it costs no
 *   extra download, and from our own image route, so the canvas isn't tainted.
 * - Each pixel of the grid is clamped per theme before use: pale in light
 *   mode, deep in dark mode, so the title, price and nav keep their contrast
 *   on any art (a white Reshiram or a black Darkrai alike).
 * - The grid (8x11, a few hundred numbers) is cached per card for the
 *   session; going back to a card is instant.
 *
 * The layout reads `pageTint` (useState) and paints it behind the nav and
 * the top of the page; the page sets it and clears it on leave.
 */
import { cardImageUrl } from "~/shared/card-image";

const GRID_W = 8;
const GRID_H = 11;

/** Flat RGB triples, GRID_W x GRID_H, row by row. */
type RawTint = number[];
export interface PageTint {
  /** Tiny PNG of the themed grid; the layout scales and blurs it. */
  image: string;
}

const SESSION_KEY = "tcgo:card-glow:v1";
const memory = new Map<string, RawTint>();

const readSession = (key: string): RawTint | null => {
  try {
    const all = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "{}");
    const value = all[key];
    return Array.isArray(value) && value.length === GRID_W * GRID_H * 3 ? value : null;
  } catch {
    return null;
  }
};
const writeSession = (key: string, tint: RawTint) => {
  try {
    const all = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "{}");
    all[key] = tint;
    // Keep it small: the last 40 cards are plenty for back-and-forth.
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 40))) delete all[k];
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked or full: memory cache still works.
  }
};

const sample = (url: string): Promise<RawTint | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = GRID_W;
        canvas.height = GRID_H;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        // The browser averages each cell as it shrinks the image.
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, GRID_W, GRID_H);
        const { data } = ctx.getImageData(0, 0, GRID_W, GRID_H);
        const out: number[] = [];
        for (let i = 0; i < data.length; i += 4) out.push(data[i]!, data[i + 1]!, data[i + 2]!);
        resolve(out);
      } catch {
        resolve(null); // Tainted canvas or decode trouble: no glow.
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

// --- colour maths -----------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const toHsl = (r: number, g: number, b: number): [number, number, number] => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
};

const toRgb = (h: number, s: number, l: number): [number, number, number] => {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
};

/** The glow as drawn: every cell pale in light mode, deep in dark mode. */
export const themedTint = (raw: RawTint, dark: boolean): PageTint | null => {
  const canvas = document.createElement("canvas");
  canvas.width = GRID_W;
  canvas.height = GRID_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const imageData = ctx.createImageData(GRID_W, GRID_H);
  for (let c = 0, i = 0; c < raw.length; c += 3, i += 4) {
    const [h, s, l] = toHsl(raw[c]!, raw[c + 1]!, raw[c + 2]!);
    const sat = clamp(s * 1.1, 0, dark ? 0.6 : 0.65);
    const light = dark ? clamp(l * 0.55, 0.1, 0.32) : clamp(0.55 + l * 0.35, 0.62, 0.88);
    const [r, g, b] = toRgb(h, sat, light);
    imageData.data[i] = r;
    imageData.data[i + 1] = g;
    imageData.data[i + 2] = b;
    imageData.data[i + 3] = 255;
  }
  ctx.putImageData(imageData, 0, 0);
  return { image: canvas.toDataURL("image/png") };
};

export const usePageTint = () => useState<PageTint | null>("pageTint", () => null);

/**
 * Keeps `pageTint` in step with the card on screen. Pass the raw catalogue
 * image URL and the width the hero renders it at.
 */
export const useCardTint = (src: Ref<string | null | undefined>, width: number) => {
  const pageTint = usePageTint();
  const { resolved } = useTheme();
  const raw = shallowRef<RawTint | null>(null);
  let request = 0;

  if (import.meta.client) {
    watch(
      src,
      async (value) => {
        const current = ++request;
        raw.value = null;
        if (!value) return;
        const url = cardImageUrl(value, { width });
        const cached = memory.get(url) ?? readSession(url);
        if (cached) {
          memory.set(url, cached);
          raw.value = cached;
          return;
        }
        const tint = await sample(url);
        if (current !== request || !tint) return;
        memory.set(url, tint);
        writeSession(url, tint);
        raw.value = tint;
      },
      { immediate: true },
    );

    watch(
      [raw, resolved],
      ([value, theme]) => {
        pageTint.value = value ? themedTint(value, theme === "dark") : null;
      },
      { immediate: true },
    );

    onBeforeUnmount(() => {
      request++;
      pageTint.value = null;
    });
  }
};
