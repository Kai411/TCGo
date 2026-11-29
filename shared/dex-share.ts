/**
 * The words on a shared Dex card link (WhatsApp, Telegram, Discord, X...):
 * the card's name and set as the title, its price and rarity as the line
 * under it. Pure, so the server tags and the tests agree.
 */
export interface DexShareCard {
  name: string;
  number?: string | null;
  setName?: string | null;
  rarity?: string | null;
  /** Market price in MYR, TCGPlayer first, second source only without it. */
  priceMyr?: number | null;
}

const formatMyr = (value: number) =>
  value.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const dexShareMeta = (card: DexShareCard): { title: string; description: string } => {
  const name = card.name.trim() || "Pokémon card";
  // Catalogue names often carry the number already ("Squirtle - 170/165").
  const number = card.number && !name.includes(card.number) ? ` #${card.number}` : "";
  const title = [`${name}${number}`, card.setName?.trim()].filter(Boolean).join(" · ");

  const price =
    card.priceMyr != null && Number.isFinite(card.priceMyr) && card.priceMyr > 0
      ? `RM ${formatMyr(card.priceMyr)} market price`
      : "Price history";
  const description = [`${price} on TCGo Dex`, card.rarity?.trim()].filter(Boolean).join(" · ");

  return { title, description };
};

/** Product ids are TCGPlayer's numeric ids. Anything else is not a Dex card. */
export const parseDexProductId = (raw: string | undefined | null): number | null => {
  const match = /^(\d{1,9})(?:\.(?:jpg|png))?$/.exec(raw ?? "");
  return match ? Number(match[1]) : null;
};
