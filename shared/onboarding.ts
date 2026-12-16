// What a new account must finish before it can buy or sell.
//
// One definition, read by the middleware that blocks, the page that collects,
// and any screen that wants to show progress — so "you still need X" and the
// thing that actually stops you can never disagree.
//
// BUYING ASKS FOR FOUR THINGS
//   1. Personal data consent  — PDPA: no collecting before they agree
//   2. Date of birth          — under 18 can't buy, bid or sell (shared/age.ts)
//   3. Confirm the email      — proves the address can receive the code
//   4. Delivery address       — nothing can be quoted or shipped without one
//
// Consent is tied to LEGAL_VERSION, so bumping it asks every member again —
// existing accounts included, which is how members who joined before this
// step existed get asked at all. Email sign-up ticks it on the form; Google
// sign-up has no form, so this step is where those accounts are asked.
//
// Identity verification is NOT here. Buying is the low-risk direction: money
// leaves the buyer and cards come back, and demanding a document scan to spend
// money is the fastest way to lose someone who has not yet seen the product
// work. It is required to SELL — see SELLER_STEPS below, where money flows the
// other way.
//
// NOT PHONE. There is no SMS provider on this project, so a phone number is
// collected as contact detail and never verified. The old beta program gated
// on a WhatsApp check that could not actually be performed.

import { hasAgeAnswer, isAdultMember } from "~/shared/age";
import { isKycVerified, type KycStatus } from "~/shared/didit";
import { LEGAL_VERSION } from "~/shared/legal";
import { hasSellerType } from "~/shared/seller-disclosure";

export type OnboardingStepId = "consent" | "age" | "email" | "address";

export interface OnboardingStep {
  id: OnboardingStepId;
  title: string;
  /** What the user gets by finishing it — not what we get. */
  blurb: string;
}

export const ONBOARDING_STEPS: OnboardingStep[] = [
  {
    id: "consent",
    title: "Your personal data",
    blurb: "What we collect, why, and your OK to go ahead.",
  },
  {
    // Right after consent, so it is asked at sign-up, and members who joined
    // before it existed are asked once on their next visit.
    id: "age",
    title: "Your date of birth",
    blurb: "You need to be 18 or over to buy, bid or sell.",
  },
  {
    id: "email",
    title: "Confirm your email",
    blurb: "So we can send order updates and receipts.",
  },
  {
    id: "address",
    title: "Delivery address",
    blurb: "Where your cards get sent. Shipping is quoted from it.",
  },
];

/** The subset of a profile these checks read. Shape-tolerant like the rest. */
export interface OnboardingView {
  /** LEGAL_VERSION the member last consented to. Written by composables/useConsent.ts. */
  consentVersion?: string | null;
  deliveryName?: string | null;
  deliveryPhone?: string | null;
  deliveryAddress1?: string | null;
  deliveryPostcode?: string | null;
  deliveryCity?: string | null;
  deliveryState?: string | null;
  kycStatus?: string | null;
  /** Server-written, private (shared/age.ts). */
  ageConfirmedAt?: number | null;
  ageDeclinedAt?: number | null;
}

/**
 * Enough of an address to quote a courier and print a label.
 *
 * address2 is deliberately absent: a unit number is optional in Malaysia and
 * demanding one blocks anyone in a landed house.
 */
export const hasDeliveryAddress = (p: OnboardingView | null | undefined): boolean =>
  !!(
    p?.deliveryName?.trim() &&
    p?.deliveryPhone?.trim() &&
    p?.deliveryAddress1?.trim() &&
    p?.deliveryPostcode?.trim() &&
    p?.deliveryCity?.trim() &&
    p?.deliveryState?.trim()
  );

/** Consented to the policies as they stand now, not an older wording. */
export const hasCurrentConsent = (p: OnboardingView | null | undefined): boolean =>
  p?.consentVersion === LEGAL_VERSION;

/**
 * Reads through isKycVerified rather than comparing a string here.
 *
 * Didit reports "Approved"; kycStatusFor() maps that to the stored value
 * "verified". Writing `=== "approved"` in this file — which is what it said
 * first — is a check that can never pass, and it would have made onboarding
 * impossible to finish rather than failing loudly.
 */
export const hasIdentity = (p: OnboardingView | null | undefined): boolean =>
  isKycVerified(p?.kycStatus as KycStatus | undefined);

/**
 * Steps that only matter once someone buys, sells or messages, so they never
 * block browsing.
 *
 * The delivery address used to gate every page, which made signing up lock
 * the app tighter than staying signed out. The email code did the same: a
 * code that was late or in spam left a new member unable to open any shop
 * page. Both are asked for where they are needed instead — checkout, a bid,
 * the seller area and messages (see needsConfirmedEmail and readyToBuy).
 * Consent still blocks: the PDPA wants it before anything else is collected.
 * So does the age question. It is one tap, it decides what the account may
 * do, and asking it later would let a minor fill a cart first.
 */
const NEEDED_TO_BUY: readonly OnboardingStepId[] = ["email", "address"];

/** What a purchase or a bid needs: 18 or over, a confirmed email and somewhere to ship. */
export const readyToBuy = (
  p: OnboardingView | null | undefined,
  emailVerified: boolean,
): boolean => isAdultMember(p) && emailVerified && hasDeliveryAddress(p);

/**
 * Routes that act in someone's name, so the email behind it must be real:
 * paying, selling and messaging other members. Bids are checked in the page.
 */
const CONFIRMED_EMAIL_PREFIXES = ["/checkout", "/seller", "/messages"];

export const needsConfirmedEmail = (path: string): boolean =>
  CONFIRMED_EMAIL_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));

/**
 * Routes closed to a member who said they are under 18: the same places that
 * act in someone's name. Buying and selling are contracts a minor can't make,
 * and messages are with adult strangers about those deals. Bids are checked
 * in the page and refused by the server. Browsing, Dex and a collection stay
 * open.
 */
export const needsAdult = needsConfirmedEmail;

/** Where a minor is sent instead. Kept off every gate so it can't loop. */
export const AGE_RESTRICTED_PATH = "/age-restricted";

export interface OnboardingState {
  /** Steps still outstanding, in the order they should be done. */
  remaining: OnboardingStepId[];
  /** The one to show now. Null when there's nothing left. */
  current: OnboardingStepId | null;
  /** The first outstanding step that keeps someone out of the marketplace. */
  blocking: OnboardingStepId | null;
  complete: boolean;
  /** 0–100, for a progress bar. */
  percent: number;
}

/**
 * @param emailVerified from the Auth token, not the profile document — the
 *        token is the only place it can't be forged from the client.
 */
export const onboardingState = (
  p: OnboardingView | null | undefined,
  emailVerified: boolean,
  /** Limit the flow to these steps, e.g. stepsNeededFor(next). */
  only?: readonly OnboardingStepId[],
): OnboardingState => {
  const done: Record<OnboardingStepId, boolean> = {
    consent: hasCurrentConsent(p),
    age: hasAgeAnswer(p),
    email: emailVerified,
    address: hasDeliveryAddress(p),
  };
  const steps = only ? ONBOARDING_STEPS.filter((s) => only.includes(s.id)) : ONBOARDING_STEPS;
  const remaining = steps.filter((s) => !done[s.id]).map((s) => s.id);
  const finished = steps.length - remaining.length;
  return {
    remaining,
    current: remaining[0] ?? null,
    blocking: remaining.find((id) => !NEEDED_TO_BUY.includes(id)) ?? null,
    complete: remaining.length === 0,
    percent: steps.length ? Math.round((finished / steps.length) * 100) : 100,
  };
};

/**
 * The steps the page someone was sent from actually needs, so finishing
 * them returns them there instead of asking for more.
 *
 * Selling and messaging need the email only. Anything else (paying,
 * bidding, or just arriving from the consent screen) gets the whole list,
 * with "Not now" for the steps that don't block browsing.
 */
export const stepsNeededFor = (next: string | null | undefined): OnboardingStepId[] => {
  const path = (next ?? "").split(/[?#]/)[0];
  if (path && path !== "/checkout" && needsConfirmedEmail(path)) return ["consent", "age", "email"];
  return ONBOARDING_STEPS.map((s) => s.id);
};

/**
 * Routes reachable with setup unfinished.
 *
 * Kept deliberately small, and it must include everything needed to FINISH —
 * plus the way out. A gate that traps someone with no route to sign out is
 * worse than no gate: they can't fix it and they can't leave.
 */
const OPEN_PREFIXES = [
  "/onboarding",
  "/login",
  "/landing",
  "/privacy-policy",
  "/terms",
  "/refund-policy",
  "/seller-policy",
  "/update-notice",
  AGE_RESTRICTED_PATH,
];

export const isOnboardingExempt = (path: string): boolean =>
  OPEN_PREFIXES.some((p) => path === p || path.startsWith(p + "/"));

// ── Selling ───────────────────────────────────────────────────────────
//
// A different bar, because money flows the other way. A buyer spends their
// own money; a seller receives someone else's, and ships a thing that has to
// arrive. So this asks for identity, a bank account, somewhere to collect
// from, and how they hand parcels over.
//
// eKYC lives HERE rather than in buyer onboarding. The bank account is
// already a real-identity anchor — you need an IC to open one in Malaysia —
// but it proves an account exists, not that the person holding it is who
// they say. That gap is what matters before money moves.
//
// RESUMABLE BY CONSTRUCTION.
// There is no stored cursor. Each step writes its own fields as it completes,
// and the current step is derived from what is still missing — so closing the
// tab and coming back lands exactly where they left off, and a step that was
// finished can never be asked for twice.

export type SellerStepId = "identity" | "seller" | "contact" | "bank" | "handover";

export interface SellerStep {
  id: SellerStepId;
  title: string;
  blurb: string;
}

export const SELLER_STEPS: SellerStep[] = [
  {
    id: "identity",
    title: "Verify your identity",
    blurb: "Your MyKad and a selfie. Buyers see a Verified badge.",
  },
  {
    // After identity: an individual's listings show their verified name.
    id: "seller",
    title: "Individual or business",
    blurb: "Who buyers see as the seller on your listings.",
  },
  {
    id: "contact",
    title: "Contact and pickup address",
    blurb: "Where couriers collect, and how buyers reach you.",
  },
  {
    id: "bank",
    title: "Bank account",
    blurb: "Where your sales get paid out.",
  },
  {
    id: "handover",
    title: "How you send parcels",
    blurb: "Drop-off or collection — it decides which rates you're quoted.",
  },
];

export interface SellerOnboardingView extends OnboardingView {
  phone?: string | null;
  whatsappNumber?: string | null;
  pickupAddress1?: string | null;
  pickupPostcode?: string | null;
  pickupCity?: string | null;
  pickupState?: string | null;
  bankCode?: string | null;
  bankName?: string | null;
  bankAccountNumber?: string | null;
  bankAccountHolder?: string | null;
  identityNumber?: string | null;
  handoverPreference?: string | null;
  sellerType?: string | null;
}

const filled = (v: unknown): boolean => !!String(v ?? "").trim();

/**
 * What the contact step still needs, in words for the seller: "contact
 * number", "pickup address", "postcode", "city", "state". Empty when done.
 *
 * Named field by field because the step as a whole can look finished when it
 * isn't: Seller settings shows the pickup address line once there's a street
 * and postcode, and the setup form prefills the number from the delivery
 * address, so a missing number or city was invisible everywhere except the
 * "4 of 5 done" count.
 */
export const missingSellerContact = (p: SellerOnboardingView | null | undefined): string[] => {
  const out: string[] = [];
  if (!filled(p?.phone) && !filled(p?.whatsappNumber)) out.push("contact number");
  if (!filled(p?.pickupAddress1)) out.push("pickup address");
  if (!filled(p?.pickupPostcode)) out.push("postcode");
  if (!filled(p?.pickupCity)) out.push("city");
  if (!filled(p?.pickupState)) out.push("state");
  return out;
};

export const hasSellerContact = (p: SellerOnboardingView | null | undefined): boolean =>
  missingSellerContact(p).length === 0;

/** "city", "city and state", "contact number, city and state". */
export const joinWords = (words: string[]): string =>
  words.length < 2
    ? (words[0] ?? "")
    : `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;

/**
 * Everything Billplz needs to send a payout.
 *
 * Mirrors payoutDetailsComplete() in shared/payout-details.ts, which is the
 * authority at payout time. Kept as a plain field check here so this module
 * stays dependency-light for the middleware; the two must agree, and the
 * test suite asserts that they do.
 */
export const hasBankDetails = (p: SellerOnboardingView | null | undefined): boolean =>
  !!(
    p?.bankCode?.trim() &&
    p?.bankAccountNumber?.trim() &&
    p?.bankAccountHolder?.trim() &&
    p?.identityNumber?.trim()
  );

export const hasHandover = (p: SellerOnboardingView | null | undefined): boolean =>
  p?.handoverPreference === "dropoff" || p?.handoverPreference === "pickup";

export interface SellerOnboardingState {
  remaining: SellerStepId[];
  current: SellerStepId | null;
  complete: boolean;
  percent: number;
}

export const sellerOnboardingState = (
  p: SellerOnboardingView | null | undefined,
): SellerOnboardingState => {
  const done: Record<SellerStepId, boolean> = {
    identity: hasIdentity(p),
    seller: hasSellerType(p),
    contact: hasSellerContact(p),
    bank: hasBankDetails(p),
    handover: hasHandover(p),
  };
  const remaining = SELLER_STEPS.filter((s) => !done[s.id]).map((s) => s.id);
  const finished = SELLER_STEPS.length - remaining.length;
  return {
    remaining,
    current: remaining[0] ?? null,
    complete: remaining.length === 0,
    percent: Math.round((finished / SELLER_STEPS.length) * 100),
  };
};

/**
 * Seller routes reachable before setup is finished.
 *
 * The onboarding page itself, and settings — because a seller who needs to
 * correct something they already entered should not have to finish a flow to
 * reach the form that fixes it.
 */
const SELLER_OPEN = ["/seller/onboarding", "/seller/settings"];

/**
 * Whether a path is inside the seller dashboard.
 *
 * Segment-aware on purpose: a bare startsWith("/seller") also matches
 * /seller-policy, which would send someone who only wants to read the rules
 * for selling into the seller setup flow.
 */
export const isSellerArea = (path: string): boolean =>
  path === "/seller" || path.startsWith("/seller/");

export const isSellerOnboardingExempt = (path: string): boolean =>
  SELLER_OPEN.some((p) => path === p || path.startsWith(p + "/"));
