// Record a member's answer to the age question (onboarding "age" step).
//
// Through the server, not a Firestore write, because the answer decides what
// the account may do and the database rules read it for the seller gate: the
// browser could otherwise mark itself 18 or over. The age is worked out here,
// on the Malaysian calendar, and only the answer is kept, never the birth
// date (shared/age.ts).
//
// Once someone says they are under 18 the answer stays. Letting them retype a
// different year until it passes would make the question decoration. Staff
// can clear it, and a MyKad check through Didit that shows 18 or over
// replaces it.

import { FieldValue } from "firebase-admin/firestore";
import { requireUser } from "~/server/utils/auth";
import { getAdminFirestore } from "~/server/utils/firebase-admin";
import { getUserProfile, privateProfileRef } from "~/server/utils/user-profile";
import { HELP_EMAIL } from "~/shared/help";
import {
  agePatch,
  isAdultMember,
  isMinorMember,
  isOfAge,
  parseBirthDate,
} from "~/shared/age";

export default defineEventHandler(async (event) => {
  const caller = await requireUser(event);
  const body = ((await readBody(event)) ?? {}) as Record<string, unknown>;

  const now = Date.now();
  const birth = parseBirthDate(body.dateOfBirth, now);
  if (!birth) {
    throw createError({ statusCode: 400, message: "Enter your date of birth as day, month and year." });
  }

  const db = getAdminFirestore();
  const profile = await getUserProfile(db, caller.uid);
  if (isMinorMember(profile)) {
    throw createError({
      statusCode: 409,
      message: `You told us you're under 18. If that was a mistake, email ${HELP_EMAIL}.`,
    });
  }
  // Already confirmed: nothing to change. The answer isn't re-decided by a
  // second submission in either direction.
  if (isAdultMember(profile)) return { ok: true, adult: true };

  const adult = isOfAge(birth, now);
  await privateProfileRef(db, caller.uid).set(agePatch(adult, "self", now, FieldValue.delete()), {
    merge: true,
  });
  return { ok: true, adult };
});
