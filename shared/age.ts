// The under-18 check: who may buy, bid and sell.
//
// WHY
// A contract with a minor is void in Malaysia (Contracts Act 1950 s.11, Age of
// Majority Act 1971), so a purchase, a binding auction bid or a sale by
// someone under 18 may not hold. The Terms and the Seller Policy already
// promise 18+; this is the code that keeps that promise.
//
// TWO SOURCES, ONE RULE
//   self  — the member types their date of birth once (onboarding "age" step,
//           POST /api/account/age). A declaration, nothing more.
//   kyc   — Didit reads the date of birth off the MyKad when a seller
//           verifies (server/api/webhooks/didit.post.ts). Evidence, and it
//           overrides whatever was declared.
//
// WHAT IS STORED (users/{uid}/private/profile, server-written only)
//   ageConfirmedAt  ms — 18 or over
//   ageDeclinedAt   ms — under 18; buying, bidding, selling and messaging stay
//                        closed until staff clear it or a MyKad check shows 18+
//   ageSource       "self" | "kyc"
// Not the birth date itself: the rule only needs the answer, so that is all
// TCGo keeps. It sits in the private record, not the public profile, because
// "this member is a child" is not something other members should be able to
// read.
//
// Shared by the client, the server and the tests. Keep it dependency-free.

/** Read by shared/legal.ts too, so the policies and the check say the same number. */
export const MINIMUM_AGE = 18;

/** Malaysia has one time zone, UTC+8, and no daylight saving. */
const MYT_OFFSET_MS = 8 * 60 * 60 * 1000;

export type AgeSource = "self" | "kyc";

export interface BirthDate {
  year: number;
  month: number; // 1-12
  day: number;
}

export interface AgeView {
  ageConfirmedAt?: number | null;
  ageDeclinedAt?: number | null;
}

/** Fields only the server writes. Mirrored in shared/private-profile.ts and firestore.rules. */
export const AGE_FIELDS = ["ageConfirmedAt", "ageDeclinedAt", "ageSource"] as const;

const isRealDate = ({ year, month, day }: BirthDate): boolean => {
  if (![year, month, day].every(Number.isInteger)) return false;
  if (month < 1 || month > 12 || day < 1) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
};

/** Today's calendar date in Malaysia. */
export const todayInMalaysia = (now: number = Date.now()): BirthDate => {
  const d = new Date(now + MYT_OFFSET_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
};

/**
 * "YYYY-MM-DD" (or a {year, month, day}) → a birth date, or null.
 *
 * Refuses dates that don't exist (31 February), dates in the future and
 * anything implying an age over 120: those are typos, and accepting them
 * would decide someone's access on a number they didn't mean.
 */
export const parseBirthDate = (raw: unknown, now: number = Date.now()): BirthDate | null => {
  let b: BirthDate | null = null;
  if (typeof raw === "string") {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
    if (m) b = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  } else if (raw && typeof raw === "object") {
    const o = raw as Record<string, unknown>;
    b = { year: Number(o.year), month: Number(o.month), day: Number(o.day) };
  }
  if (!b || !isRealDate(b)) return null;
  const age = ageOn(b, now);
  if (age < 0 || age > 120) return null;
  return b;
};

/**
 * Whole years old on the Malaysian calendar date of `now`.
 *
 * Someone born on 29 February turns a year older on 1 March in non-leap
 * years, which is how Malaysian law counts it too.
 */
export const ageOn = (b: BirthDate, now: number = Date.now()): number => {
  const t = todayInMalaysia(now);
  let age = t.year - b.year;
  if (t.month < b.month || (t.month === b.month && t.day < b.day)) age -= 1;
  return age;
};

export const isOfAge = (b: BirthDate, now: number = Date.now()): boolean =>
  ageOn(b, now) >= MINIMUM_AGE;

/**
 * The birth date in a MyKad number (YYMMDD-PB-###G), or null.
 *
 * The number carries a two-digit year, so the century is a guess: a year
 * ahead of this one is read as the 1900s. That only misreads people aged 100
 * or more, and a birth date Didit reads directly is always preferred.
 */
export const birthDateFromMyKad = (ic: unknown, now: number = Date.now()): BirthDate | null => {
  if (typeof ic !== "string") return null;
  const digits = ic.replace(/[\s-]/g, "");
  if (!/^\d{12}$/.test(digits)) return null;
  const yy = Number(digits.slice(0, 2));
  const thisYY = todayInMalaysia(now).year % 100;
  const century = yy > thisYY ? 1900 : 2000;
  const b = { year: century + yy, month: Number(digits.slice(2, 4)), day: Number(digits.slice(4, 6)) };
  return parseBirthDate(b, now);
};

/** Answered the age question either way. Done for onboarding. */
export const hasAgeAnswer = (p: AgeView | null | undefined): boolean =>
  !!p?.ageConfirmedAt || !!p?.ageDeclinedAt;

/** May buy, bid and sell. Under 18 always wins over a confirmation. */
export const isAdultMember = (p: AgeView | null | undefined): boolean =>
  !!p?.ageConfirmedAt && !p?.ageDeclinedAt;

/** Answered, and the answer was under 18. */
export const isMinorMember = (p: AgeView | null | undefined): boolean => !!p?.ageDeclinedAt;

/**
 * The private-profile patch for an age decision.
 *
 * `remove` stands in for FieldValue.delete() so this stays dependency-free;
 * the caller passes the real sentinel.
 */
export const agePatch = <D>(adult: boolean, source: AgeSource, now: number, remove: D) =>
  adult
    ? { ageConfirmedAt: now, ageDeclinedAt: remove, ageSource: source }
    : { ageConfirmedAt: remove, ageDeclinedAt: now, ageSource: source };

/** Message for a server refusal, shown as is. */
export const UNDER_AGE_MESSAGE = `You need to be ${MINIMUM_AGE} or over to buy, bid or sell on TCGo.`;
export const AGE_MISSING_MESSAGE = "Confirm your date of birth before buying, bidding or selling.";

/** Server-side refusal reason, or null when allowed. */
export const ageRefusal = (p: AgeView | null | undefined): string | null =>
  isMinorMember(p) ? UNDER_AGE_MESSAGE : isAdultMember(p) ? null : AGE_MISSING_MESSAGE;
