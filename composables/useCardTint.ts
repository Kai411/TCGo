/**
 * A soft background tint taken from a card's own art, for the Dex card page's
 * phone hero (kai 2026-11-29). Two colours: the top of the art and the lower
 * part of it, so a Squirtle on a beach reads as sea fading into sand.
 *
 * - Read from the same image URL the hero draws (same width), so it costs no
 *   extra download, and from our own image route, so the canvas isn't tainted.
 * - Cached per card for the session; going back to a card is instant.
 * - Clamped per theme before use: light mode keeps every tint pale, dark mode
 *   keeps it deep, so the title, price and nav icons keep their contrast on
 *   any art (a white Reshiram or a black Darkrai alike).
 *
 * The layout reads `pageTint` (useState) to paint the gradient behind the nav
 * and page top; the page sets it and clears it on leave.
 */
import { cardImageUrl } from "~/shared/card-image";

type Rgb = [number, number, number];
interface RawTint {
  top: Rgb;
  bottom: Rgb;
}
export interface PageTint {
  top: string;
  bottom: string;
}

const SESSION_KEY = "tcgo:card-tint:v1";
const memory = new Map<string, RawTint>();

const readSession = (key: string): RawTint | null => {
  try {
    const all = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "{}");
    return all[key] ?? null;
  } catch {
    return null;
  }
};
const writeSession = (key: string, tint: RawTint) => {
  try {
    const all = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "{}");
    all[key] = tint;
    // Keep it small: the last 60 cards are plenty for back-and-forth.
    const keys = Object.keys(all);
    for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete all[k];
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked or full: memory cache still works.
  }
};

/** Average colour of a band of the sampled image (rows y0..y1, inset sides). */
const band = (data: Uint8ClampedArray, w: number, y0: number, y1: number): Rgb => {
  let r = 0, g = 0, b = 0, n = 0;
  const x0 = Math.round(w * 0.12);
  const x1 = Math.round(w * 0.88);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3]! < 128) continue;
      r += data[i]!; g += data[i + 1]!; b += data[i + 2]!; n++;
    }
  }
  return n ? [r / n, g / n, b / n] : [200, 200, 200];
};

const sample = (url: string): Promise<RawTint | null> =>
  new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => {
      try {
        const w = 20, h = 28;
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        const { data } = ctx.getImageData(0, 0, w, h);
        // Skip the outer frame rows; art sits roughly in the top half on a
        // standard card and fills the card on full arts — both read fine.
        resolve({
          top: band(data, w, Math.round(h * 0.1), Math.round(h * 0.3)),
          bottom: band(data, w, Math.round(h * 0.42), Math.round(h * 0.6)),
        });
      } catch {
        resolve(null); // Tainted canvas or decode trouble: no tint.
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });

// --- colour maths -----------------------------------------------------------

const toHsl = ([r, g, b]: Rgb): [number, number, number] => {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** The tint as used on screen: pale in light mode, deep in dark mode. */
export const themedTint = (raw: RawTint, dark: boolean): PageTint => {
  const fix = (rgb: Rgb) => {
    const [h, s, l] = toHsl(rgb);
    const sat = Math.round(clamp(s, 0, dark ? 0.45 : 0.55) * 100);
    const light = Math.round((dark ? clamp(l * 0.45, 0.13, 0.26) : clamp(0.58 + l * 0.3, 0.66, 0.85)) * 100);
    return `${Math.round(h)} ${sat}% ${light}%`;
  };
  return { top: fix(raw.top), bottom: fix(raw.bottom) };
};

export const usePageTint = () => useState<PageTint | null>("pageTint", () => null);

/**
 * Keeps `pageTint` in step with the card on screen. Pass the raw catalogue
 * image URL and the width the hero renders it at.
 */
export const useCardTint = (src: Ref<string | null | undefined>, width: number) => {
  const pageTint = usePageTint();
  const { resolved } = useTheme();
  const raw = ref<RawTint | null>(null);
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
