/**
 * GET /og/dex/<productId>.jpg — the picture on a shared Dex card link.
 *
 * Built once per card from the catalogue art (see server/utils/dex-og-image)
 * and then held by Netlify's CDN: card art does not change, so a week at the
 * edge is safe, and a link pasted into a busy group chat costs one render.
 * Any failure (no art, art host down, unknown card) redirects to the generic
 * site image, so a preview never comes up blank.
 */
import { parseDexProductId } from "~/shared/dex-share";

const FALLBACK = "/og.webp";

let logo: Buffer | null = null;
const loadLogo = async () => {
  if (logo) return logo;
  const raw = await useStorage("assets:server").getItemRaw("og/tcgo-wordmark-white.png");
  logo = raw ? Buffer.from(raw as ArrayBuffer) : null;
  return logo;
};

/**
 * The card is drawn about 405px wide, so TCGPlayer's 400px variant is plenty
 * and a fraction of the 1000px one's download. The stored URL (200px) is the
 * fallback if the 400px one is missing.
 */
const fetchArt = async (stored: string): Promise<Buffer | null> => {
  const sized = stored.replace(/_200w(?=\.[a-z]+$)/i, "_400w");
  for (const url of sized === stored ? [stored] : [sized, stored]) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) return Buffer.from(await res.arrayBuffer());
    } catch {
      // Try the next size.
    }
  }
  return null;
};

export default defineEventHandler(async (event) => {
  const productId = parseDexProductId(getRouterParam(event, "file"));
  if (productId == null) return sendRedirect(event, FALLBACK, 302);

  try {
    // The logo, the art URL and then the art, with the logo read alongside.
    const [imageUrl, mark] = await Promise.all([fetchDexCardArt(productId), loadLogo()]);
    if (!imageUrl || !mark) return sendRedirect(event, FALLBACK, 302);

    const art = await fetchArt(imageUrl);
    if (!art) return sendRedirect(event, FALLBACK, 302);

    const image = await renderDexOgImage(art, mark);
    setHeader(event, "content-type", "image/jpeg");
    setHeader(event, "cache-control", "public, max-age=86400");
    setHeader(
      event,
      "netlify-cdn-cache-control",
      "public, durable, s-maxage=604800, stale-while-revalidate=86400",
    );
    return image;
  } catch {
    return sendRedirect(event, FALLBACK, 302);
  }
});
