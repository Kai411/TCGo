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
import { upscaleSource } from "~/shared/card-image";

const FALLBACK = "/og.webp";

let logo: Buffer | null = null;
const loadLogo = async () => {
  if (logo) return logo;
  const raw = await useStorage("assets:server").getItemRaw("og/tcgo-wordmark-white.png");
  logo = raw ? Buffer.from(raw as ArrayBuffer) : null;
  return logo;
};

export default defineEventHandler(async (event) => {
  const productId = parseDexProductId(getRouterParam(event, "file"));
  if (productId == null) return sendRedirect(event, FALLBACK, 302);

  try {
    const card = await fetchDexShareCard(productId);
    if (!card?.imageUrl) return sendRedirect(event, FALLBACK, 302);

    const res = await fetch(upscaleSource(card.imageUrl), {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return sendRedirect(event, FALLBACK, 302);
    const art = Buffer.from(await res.arrayBuffer());

    const mark = await loadLogo();
    if (!mark) return sendRedirect(event, FALLBACK, 302);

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
