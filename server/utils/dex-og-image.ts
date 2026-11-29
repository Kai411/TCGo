/**
 * The picture on a shared Dex card link: the card itself, centred on a
 * blurred, darkened wash of its own art (the same Ambilight idea as the card
 * page's phone hero), with the TCGo wordmark in the corner. 1200x630, the
 * size WhatsApp, Facebook, Discord and X all crop to cleanly.
 *
 * Pure image work on buffers, so it can be tested without a server.
 */
import sharp from "sharp";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const CARD_MAX_H = 566; // leaves a 32px margin top and bottom
const CARD_MAX_W = 760; // sealed products are wider than cards
const RADIUS_RATIO = 0.045; // a card's corner, relative to its width
const LOGO_MARGIN = 34;

const roundedMask = (w: number, h: number, r: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="${r}" ry="${r}"/></svg>`,
  );

/** A soft shadow under the card, drawn on a full-frame layer. */
const shadow = (left: number, top: number, w: number, h: number, r: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH}" height="${OG_HEIGHT}">
      <filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter>
      <rect x="${left}" y="${top + 10}" width="${w}" height="${h}" rx="${r}" fill="#000" fill-opacity="0.55" filter="url(#s)"/>
    </svg>`,
  );

export const renderDexOgImage = async (art: Buffer, logo: Buffer): Promise<Buffer> => {
  // The glow: the art stretched past the frame, blurred hard and darkened so
  // the card and the white wordmark stand out on any art.
  const glow = await sharp(art)
    .resize(OG_WIDTH, OG_HEIGHT, { fit: "cover", position: "centre" })
    .blur(60)
    .modulate({ brightness: 0.68, saturation: 1.6 })
    .toBuffer();

  // The card, rounded like a real one.
  const fitted = await sharp(art)
    .resize(CARD_MAX_W, CARD_MAX_H, { fit: "inside" })
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = fitted.info;
  const r = Math.round(w * RADIUS_RATIO);
  const card = await sharp(fitted.data)
    .ensureAlpha()
    .composite([{ input: roundedMask(w, h, r), blend: "dest-in" }])
    .png()
    .toBuffer();

  const left = Math.round((OG_WIDTH - w) / 2);
  const top = Math.round((OG_HEIGHT - h) / 2);

  const logoMeta = await sharp(logo).metadata();
  const logoW = logoMeta.width ?? 0;
  const logoH = logoMeta.height ?? 0;

  return sharp(glow)
    .composite([
      { input: shadow(left, top, w, h, r), left: 0, top: 0 },
      { input: card, left, top },
      {
        input: logo,
        left: OG_WIDTH - logoW - LOGO_MARGIN,
        top: OG_HEIGHT - logoH - LOGO_MARGIN + 6,
      },
    ])
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
};
