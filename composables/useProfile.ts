import {
  defaultAddress,
  fromFlatFields,
  toFlatFields,
  type Address,
} from "~/shared/addresses";
import {
  deleteField,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from "firebase/firestore";
import {
  legacyPrivateFields,
  mergeProfile,
  PRIVATE_PROFILE_DOC,
  splitProfileWrite,
} from "~/shared/private-profile";
import { effectScope, ref, onUnmounted, watch } from "vue";
import type { KycStatus } from "~/shared/didit";

export type MembershipTier = "free" | "premium";

export type SubscriptionStatus =
  | "active"
  | "past_due"
  | "canceled"
  | "trialing"
  | "incomplete";

export interface UserProfile {
  uid: string;
  displayName: string;
  photoURL: string;
  customName: string;
  phone: string;
  /**
   * Contact number, kept as-is when the beta programme was removed.
   *
   * It is a phone number and nothing more — the WhatsApp *verification* it
   * used to gate on is gone, because there is no SMS provider on this
   * project and the check could never actually be performed.
   */
  whatsappNumber?: string;
  usePhoneAsWhatsapp: boolean;
  // Legacy: per-seller default shipping prices, seeded onto new listings.
  // Superseded by live quoting at checkout — kept so old listings and orders
  // still read correctly, but no longer editable and not used for new orders.
  shippingWM?: number;
  shippingEM?: number;
  favouritesPublic: boolean;
  trustScore: number;
  createdAt: number;
  tier: MembershipTier;
  scansUsed: number;
  // Epoch ms of the next monthly reset (1st of next month, 00:00 local).
  scansResetAt: number;
  // Stripe subscription fields — only written by the webhook.
  stripeCustomerId?: string;
  stripeSubscriptionId?: string;
  subscriptionStatus?: SubscriptionStatus;
  currentPeriodEnd?: number;
  cancelAtPeriodEnd?: boolean;
  // Card-free preview — set when user claims the +5 bonus scans.
  bonusScansRemaining?: number;
  bonusScansClaimedAt?: number;

  /**
   * The address book. Source of truth for where things ship.
   *
   * The `delivery*` fields below are a MIRROR of whichever entry is default —
   * kept because the cart, order page and onboarding gate still read them.
   * Write through saveAddresses() so the two can never disagree.
   */
  addresses?: Address[];

  // ── Buyer delivery address (mirror of the default address) ──────────
  // Where this user's purchases get shipped. Saved here so the cart can quote
  // live shipping before checkout — without a destination there's nothing to
  // quote against. Still editable per-order at payment time.
  deliveryName?: string;
  deliveryPhone?: string;
  deliveryAddress1?: string;
  deliveryAddress2?: string;
  deliveryPostcode?: string;
  deliveryCity?: string;
  deliveryState?: string; // state code, e.g. "sgr"

  /** Public stand-in for phone/whatsappNumber, which are private. */
  hasContact?: boolean;

  // ── Seller KYC ──────────────────────────────────────────────────────
  // The IC, bank account, contact and address fields in this type live in
  // users/{uid}/private/profile — see shared/private-profile.ts. useMyProfile
  // merges them back in for the owner; nobody else can read them.
  // Bank account for payouts (Billplz Payment Orders / manual transfer).
  bankCode?: string; // Billplz bank_code (SWIFT) — see shared/banks.ts
  bankName?: string; // display only, denormalised from bankCode
  bankAccountNumber?: string;
  bankAccountHolder?: string;
  identityNumber?: string; // IC — required by Billplz Mass Payment
  // Pickup address for shipments — the origin we quote shipping from.
  pickupAddress1?: string;
  pickupAddress2?: string;
  pickupPostcode?: string;
  pickupCity?: string;
  pickupState?: string; // state code, e.g. "sgr"
  // How this seller hands parcels to the courier. Decides which services we're
  // allowed to quote — the cheapest rate is usually drop-off only, and quoting
  // it to a seller who expects collection gives a price they can't book at.
  handoverPreference?: "dropoff" | "pickup";
  /** The shop's own payment QR image (Cloudinary URL), shown on the POS. Private. */
  posPaymentQr?: string;

  // ── Identity verification (Didit) ───────────────────────────────────
  // Written ONLY by the Didit webhook, never by the client. Firestore rules
  // must keep these read-only to the owner, or the gate is decorative.
  kycStatus?: KycStatus;
  kycStatusAt?: number;
  kycSessionId?: string;
  kycStartedAt?: number;
  kycVerifiedAt?: number;
  /** Name as it appeared on the verified document — match payouts against it. */
  kycVerifiedName?: string;
  /** MyKad number Didit read. Server-written; payouts are sent with it. */
  kycIdentityNumber?: string;
  kycDocumentType?: string;
  kycIssuingState?: string;
  kycDeclineReason?: string | null;
  /** The under-18 check (shared/age.ts). Server-written, private. */
  ageConfirmedAt?: number | null;
  ageDeclinedAt?: number | null;
  ageSource?: "self" | "kyc";
  // Courier brands this seller would rather ship with, e.g. ["J&T Express"].
  // Best-effort: if none serve a given route, quoting falls back to the
  // cheapest available rather than blocking the sale.
  preferredCouriers?: string[];
  sellerKycCompletedAt?: number;
}

export const useProfile = (uid?: string) => {
  const { firestore } = useFirebase();
  const profile = ref<UserProfile | null>(null);
  const loading = ref(true);

  let unsubscribe: Unsubscribe | null = null;

  const listen = (targetUid: string) => {
    loading.value = true;
    unsubscribe?.();
    const profileDoc = doc(firestore!, "users", targetUid);
    unsubscribe = onSnapshot(profileDoc, (snapshot) => {
      if (snapshot.exists()) {
        profile.value = { ...snapshot.data(), uid: targetUid } as UserProfile;
      } else {
        profile.value = null;
      }
      loading.value = false;
    });
  };

  if (uid) {
    listen(uid);
  }

  onUnmounted(() => {
    unsubscribe?.();
  });

  return { profile, loading, listen };
};

// Module-level singleton. Previously each component that needed the
// current user's profile (navbar, profile page, every create form,
// auction detail, etc.) opened its own users/{uid} subscription.
const profile = ref<UserProfile | null>(null);
const loading = ref(true);
const isNewUser = ref(false);
let myProfileInitialized = false;
let myProfileUnsubscribe: Unsubscribe | null = null;
let myPrivateUnsubscribe: Unsubscribe | null = null;
let lastUserId: string | null = null;

// The two halves of the signed-in user's profile. `profile` is always their
// merge, so callers never need to know which document a field lives in.
let publicPart: UserProfile | null = null;
let privatePart: Record<string, unknown> | null = null;
let migratingPrivate = false;
// Loading ends only once BOTH documents have answered. Ending it on the
// public one alone would let the seller gate see a profile with no bank
// details for a moment and bounce a finished seller back to setup.
let publicLoaded = false;
let privateLoaded = false;
const settle = () => {
  if (publicLoaded && privateLoaded) loading.value = false;
};
const publish = () => {
  profile.value = mergeProfile(publicPart as any, privatePart) as UserProfile | null;
};

export const useMyProfile = () => {
  const { firestore } = useFirebase();
  const { user } = useAuth();

  if (!myProfileInitialized) {
    myProfileInitialized = true;
    // Detached effect scope keeps the watch alive across navigations.
    effectScope(true).run(() => {
      watch(
        user,
        (u) => {
        if ((u?.uid || null) === lastUserId) return;
        lastUserId = u?.uid || null;
        myProfileUnsubscribe?.();
        myProfileUnsubscribe = null;
        myPrivateUnsubscribe?.();
        myPrivateUnsubscribe = null;
        publicPart = null;
        privatePart = null;
        publicLoaded = false;
        privateLoaded = false;
        if (u) {
          loading.value = true;
          const profileDoc = doc(firestore!, "users", u.uid);
          const privateDoc = doc(firestore!, "users", u.uid, "private", PRIVATE_PROFILE_DOC);
          myPrivateUnsubscribe = onSnapshot(
            privateDoc,
            (snapshot) => {
              privatePart = snapshot.exists() ? snapshot.data() : {};

              // Turn a pre-address-book profile into its first card.
              //
              // Runs once: the condition stops matching as soon as the list
              // exists. It reads the private document because that is where
              // the delivery fields live (moved there by the step below on
              // the public listener, or by the migration script). A failure
              // degrades to the flat fields, which still work on their own.
              if (!Array.isArray(privatePart.addresses) && privatePart.deliveryAddress1) {
                const first = fromFlatFields(privatePart);
                if (first) setDoc(privateDoc, { addresses: [first] }, { merge: true }).catch(() => {});
              }
              if (publicPart) publish();
              privateLoaded = true;
              settle();
            },
            (error) => {
              console.error("[useMyProfile] private listener error:", error);
              privateLoaded = true;
              settle();
            },
          );
          myProfileUnsubscribe = onSnapshot(
            profileDoc,
            (snapshot) => {
              if (snapshot.exists()) {
                const data = snapshot.data();
                // Backfill quota fields for users created before membership shipped.
                const now = new Date();
                const firstOfNextMonth = new Date(
                  now.getFullYear(),
                  now.getMonth() + 1,
                  1,
                ).getTime();
                publicPart = {
                  tier: "free",
                  scansUsed: 0,
                  scansResetAt: firstOfNextMonth,
                  ...data,
                  uid: u.uid,
                } as UserProfile;
                publish();
                isNewUser.value = false;

                // Move personal data written before the private document
                // existed. Copy first, then remove from the public document,
                // so a failure part-way leaves a duplicate, never a loss.
                // Runs once: the condition stops matching after the delete.
                const legacy = legacyPrivateFields(data);
                if (Object.keys(legacy).length && !migratingPrivate) {
                  migratingPrivate = true;
                  const removals = Object.fromEntries(
                    Object.keys(legacy).map((k) => [k, deleteField()]),
                  );
                  // Server-written fields can't be copied by the owner; the
                  // migration script moves those.
                  const { priv } = splitProfileWrite(legacy);
                  for (const k of ["kycVerifiedName", "kycDocumentType", "kycIssuingState", "kycDeclineReason"]) {
                    delete priv[k];
                    delete removals[k];
                  }
                  const hasContact = !!(String(legacy.phone ?? "").trim() || String(legacy.whatsappNumber ?? "").trim());
                  setDoc(privateDoc, priv, { merge: true })
                    .then(() => updateDoc(profileDoc, { ...removals, hasContact }))
                    .catch((e) => console.error("[useMyProfile] private migration failed:", e))
                    .finally(() => {
                      migratingPrivate = false;
                    });
                }

                // Adopt the Auth display name for accounts that were created
                // before registration wrote it here. Those profiles carry an
                // empty customName, so the settings field showed "Anonymous"
                // while the header — which reads the Auth token — showed the
                // real name. Writes once, then the condition stops matching.
                if (!data.customName && u.displayName) {
                  updateDoc(profileDoc, {
                    customName: u.displayName,
                    displayName: u.displayName,
                  }).catch(() => {
                    // Not worth surfacing: the name is cosmetic and the user
                    // can set it on the settings page regardless.
                  });
                }
              } else {
                // New user — create a minimal profile and flag them
                const now = new Date();
                const firstOfNextMonth = new Date(
                  now.getFullYear(),
                  now.getMonth() + 1,
                  1,
                ).getTime();
                const newProfile: UserProfile = {
                  uid: u.uid,
                  displayName: u.displayName || "Anonymous",
                  photoURL: u.photoURL || "",
                  // Seeded from the Auth profile so a Google sign-in arrives
                  // already named. Email signups race this — the listener
                  // fires the moment the account exists, before the display
                  // name has been written to it — so registerWithEmail also
                  // writes customName itself once it knows the value.
                  customName: u.displayName || "",
                  phone: "",
                  whatsappNumber: "",
                  usePhoneAsWhatsapp: true,
                  favouritesPublic: true,
                  trustScore: 100,
                  createdAt: Date.now(),
                  tier: "free",
                  scansUsed: 0,
                  scansResetAt: firstOfNextMonth,
                };
                // Merged, not overwritten: registration may already have
                // written the display name into this document a moment ago,
                // and a bare setDoc would erase it.
                const { pub, priv } = splitProfileWrite(newProfile as any);
                setDoc(profileDoc, pub, { merge: true });
                if (Object.keys(priv).length) setDoc(privateDoc, priv, { merge: true });
                publicPart = newProfile;
                publish();
                isNewUser.value = true;
              }
              publicLoaded = true;
              settle();
            },
            (error) => {
              console.error("[useMyProfile] listener error:", error);
              publicLoaded = true;
              settle();
            },
          );
        } else {
          publicPart = null;
          privatePart = null;
          profile.value = null;
          isNewUser.value = false;
          loading.value = false;
        }
        },
        { immediate: true },
      );
    });
  }

  const updateProfile = async (
    data: Partial<Omit<UserProfile, "uid" | "createdAt">>,
  ) => {
    if (!user.value) return;
    const profileDoc = doc(firestore!, "users", user.value.uid);
    // Personal fields go to the private document; see shared/private-profile.
    const { pub, priv } = splitProfileWrite(data as Record<string, unknown>);
    if (Object.keys(priv).length) {
      await setDoc(
        doc(firestore!, "users", user.value.uid, "private", PRIVATE_PROFILE_DOC),
        priv,
        { merge: true },
      );
    }
    if (Object.keys(pub).length) await updateDoc(profileDoc, pub);
    if (data.customName || data.photoURL) {
      isNewUser.value = false;
    }
  };

  const updateCustomName = async (newName: string) => {
    await updateProfile({ customName: newName });
  };

  /**
   * Write the address book, and the mirror, in one go.
   *
   * The ONLY thing that should write `addresses` or the `delivery*` fields.
   * Two writes that could be made separately are two writes that will
   * eventually disagree — and the disagreement would show up as a cart
   * shipping to an address the user had already deleted.
   */
  const saveAddresses = async (list: Address[]) => {
    await updateProfile({
      addresses: list,
      ...toFlatFields(defaultAddress(list)),
    });
  };

  return { profile, loading, isNewUser, updateProfile, updateCustomName, saveAddresses };
};
