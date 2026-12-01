// What the shop listing and auction pages show under the title and in the
// "Card details" table. One builder so the two pages can't drift apart.
//
// Set and card number live in the line under the title only, so the table
// never repeats them. Condition (or grade / sealed) comes first: it is what a
// buyer checks first. Dependency-free: shared with the tests.

export interface DetailRow {
  label: string;
  value: string;
}

export interface DetailSource {
  cardSet?: string | null;
  cardNumber?: string | null;
  productType?: string | null;
  condition?: string | null;
  gradingProvider?: string | null;
  customGradingProvider?: string | null;
  grade?: string | null;
  certNumber?: string | null;
  rarity?: string | null;
  variant?: string | null;
  edition?: string | null;
  language?: string | null;
  artist?: string | null;
  pickupAvailable?: boolean | null;
}

const clean = (v: unknown): string => (v === undefined || v === null ? "" : String(v).trim());

/** "Black and White · 115/114", or whichever half exists. */
export const listingSubtitle = (s: DetailSource): string =>
  [clean(s.cardSet), clean(s.cardNumber)].filter(Boolean).join(" · ");

export const gradingLabel = (s: DetailSource): string =>
  s.gradingProvider === "Others" ? clean(s.customGradingProvider) || "Graded" : clean(s.gradingProvider);

/** The rows both pages share. Pages append their own (e.g. starting price). */
export const listingDetailRows = (s: DetailSource): DetailRow[] => {
  const rows: DetailRow[] = [];
  const add = (label: string, value: unknown) => {
    const v = clean(value);
    if (v) rows.push({ label, value: v });
  };
  if (s.productType === "Graded") {
    add("Grade", `${gradingLabel(s)} ${clean(s.grade)}`.trim());
    add("Cert number", s.certNumber);
  } else if (s.productType === "Sealed") {
    add("Type", "Sealed product");
  } else {
    add("Condition", s.condition);
  }
  add("Rarity", s.rarity);
  add("Variant", s.variant);
  add("Edition", s.edition);
  add("Language", clean(s.language) || "EN");
  add("Illustrator", s.artist);
  if (s.pickupAvailable) add("Pickup", "Available");
  return rows;
};
