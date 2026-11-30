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

/**
 * A soft shadow under the card, drawn at a quarter of the size and scaled up
 * to the full frame: blurring at full size was the slowest step.
 */
const SHADOW_SCALE = 4;
const shadow = (left: number, top: number, w: number, h: number, r: number) => {
  const k = SHADOW_SCALE;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_WIDTH / k}" height="${Math.ceil(OG_HEIGHT / k)}">
      <filter id="s" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${16 / k}"/></filter>
      <rect x="${left / k}" y="${(top + 10) / k}" width="${w / k}" height="${h / k}" rx="${r / k}" fill="#000" fill-opacity="0.55" filter="url(#s)"/>
    </svg>`;
  return sharp(Buffer.from(svg))
    .resize(OG_WIDTH, OG_HEIGHT, { fit: "fill", kernel: "cubic" })
    .png({ compressionLevel: 0 })
    .toBuffer();
};

export const renderDexOgImage = async (art: Buffer, logo: Buffer): Promise<Buffer> => {
  // The glow: the art stretched past the frame, blurred hard and darkened so
  // the card and the white wordmark stand out on any art.
  // Blurred at a tenth of the size and then scaled up: the same soft light
  // for a fraction of the work of blurring 1200x630 pixels.
  const glow = await sharp(
    await sharp(art)
      .resize(OG_WIDTH / 10, OG_HEIGHT / 10, { fit: "cover", position: "centre" })
      .blur(6)
      .modulate({ brightness: 0.68, saturation: 1.6 })
      .toBuffer(),
  )
    .resize(OG_WIDTH, OG_HEIGHT, { kernel: "cubic" })
    .blur(4)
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
    .png({ compressionLevel: 0 })
    .toBuffer();

  const left = Math.round((OG_WIDTH - w) / 2);
  const top = Math.round((OG_HEIGHT - h) / 2);

  const logoMeta = await sharp(logo).metadata();
  const logoW = logoMeta.width ?? 0;
  const logoH = logoMeta.height ?? 0;

  return sharp(glow)
    .composite([
      { input: await shadow(left, top, w, h, r), left: 0, top: 0 },
      { input: card, left, top },
      {
        input: logo,
        left: OG_WIDTH - logoW - LOGO_MARGIN,
        top: OG_HEIGHT - logoH - LOGO_MARGIN + 6,
      },
    ])
    .jpeg({ quality: 84 })
    .toBuffer();
};
