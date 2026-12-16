// Fill in the age answer (shared/age.ts) for sellers who verified with Didit
// before the under-18 check existed, from the MyKad number Didit read.
//
// Why: the seller gate in firestore.rules now also needs the member to be 18
// or over. Without this, every existing verified seller would be asked for
// their birth date on their next visit, and a seller who verified while under
// 18 would carry on selling until then. The MyKad number is evidence; a typed
// date is not, so this answer is marked source "kyc".
//
//   node --experimental-strip-types scripts/backfill-age-from-mykad.mjs        # dry run
//   node --experimental-strip-types scripts/backfill-age-from-mykad.mjs --yes  # apply
//
// Paste the new firestore.rules first (they allow these fields in the private
// record), and deploy the app, then run this.
//
// Prints uids and the outcome only, never the IC number. Members who already
// have a "kyc" answer are skipped. A member under 18 by their MyKad has their
// verification set to declined, as the webhook now does, and their live
// listings are listed (not changed) so staff can hide them in Mint Condition.

import { readFileSync } from "node:fs";
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { PRIVATE_PROFILE_DOC } from "../shared/private-profile.ts";
import { agePatch, birthDateFromMyKad, isOfAge, MINIMUM_AGE } from "../shared/age.ts";

const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.trim() && !l.trim().startsWith("#") && l.includes("="))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);
if (!getApps().length) {
  initializeApp({
    credential: cert(
      JSON.parse(Buffer.from(env.NUXT_FIREBASE_SERVICE_ACCOUNT, "base64").toString("utf8")),
    ),
  });
}
const db = getFirestore();
const confirmed = process.argv.includes("--yes");
const now = Date.now();

const verified = await db.collection("users").where("kycStatus", "==", "verified").get();
const counts = { adult: 0, under: 0, noNumber: 0, skipped: 0 };

for (const u of verified.docs) {
  const privRef = u.ref.collection("private").doc(PRIVATE_PROFILE_DOC);
  const priv = (await privRef.get()).data() ?? {};
  if (priv.ageSource === "kyc") {
    counts.skipped++;
    continue;
  }
  const birth = birthDateFromMyKad(priv.kycIdentityNumber ?? priv.identityNumber, now);
  if (!birth) {
    counts.noNumber++;
    console.log(`${u.id}: no readable MyKad number, will be asked for a birth date`);
    continue;
  }
  const adult = isOfAge(birth, now);
  counts[adult ? "adult" : "under"]++;
  console.log(`${u.id}: ${adult ? `${MINIMUM_AGE} or over` : `UNDER ${MINIMUM_AGE}`}`);

  if (!adult) {
    const [cards, auctions] = await Promise.all([
      db.collection("cards").where("sellerUid", "==", u.id).get(),
      db.collection("auctions").where("sellerUid", "==", u.id).where("status", "==", "active").get(),
    ]);
    const live = cards.docs.filter((d) => !d.data().sold && !d.data().hidden).length;
    console.log(`  ${live} live listing(s), ${auctions.size} active auction(s): review in Mint Condition`);
  }
  if (!confirmed) continue;

  const batch = db.batch();
  batch.set(privRef, agePatch(adult, "kyc", now, FieldValue.delete()), { merge: true });
  if (!adult) {
    batch.set(u.ref, { kycStatus: "declined", kycStatusAt: now }, { merge: true });
    batch.set(privRef, { kycDeclineReason: `Under ${MINIMUM_AGE}` }, { merge: true });
  }
  await batch.commit();
}

console.log(
  `\n${verified.size} verified: ${counts.adult} adult, ${counts.under} under ${MINIMUM_AGE}, ` +
    `${counts.noNumber} without a number, ${counts.skipped} already done.`,
);
if (!confirmed) console.log("Dry run. Nothing was changed. Run again with --yes to apply.");
