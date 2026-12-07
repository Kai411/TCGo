// The under-18 check (shared/age.ts) and where it is enforced.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  AGE_FIELDS,
  MINIMUM_AGE,
  agePatch,
  ageOn,
  ageRefusal,
  birthDateFromMyKad,
  hasAgeAnswer,
  isAdultMember,
  isMinorMember,
  isOfAge,
  parseBirthDate,
  todayInMalaysia,
} from "~/shared/age";
import { SERVER_PRIVATE_FIELDS, isPrivateField } from "~/shared/private-profile";
import { LEGAL_VERSION, POLICY_DEFAULTS } from "~/shared/legal";
import {
  AGE_RESTRICTED_PATH,
  isOnboardingExempt,
  needsAdult,
  onboardingState,
  readyToBuy,
} from "~/shared/onboarding";

// 2026-12-07 12:00 in Malaysia (04:00 UTC).
const NOW = Date.UTC(2026, 11, 7, 4, 0, 0);
const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("age on the Malaysian calendar", () => {
  it("turns 18 on the birthday, not the day after", () => {
    assert.equal(ageOn({ year: 2008, month: 12, day: 7 }, NOW), 18);
    assert.equal(ageOn({ year: 2008, month: 12, day: 8 }, NOW), 17);
    assert.equal(isOfAge({ year: 2008, month: 12, day: 7 }, NOW), true);
    assert.equal(isOfAge({ year: 2008, month: 12, day: 8 }, NOW), false);
  });

  it("uses Malaysian time, not UTC", () => {
    // 6 Dec 17:00 UTC is already 7 Dec 01:00 in Malaysia.
    const lateUtc = Date.UTC(2026, 11, 6, 17, 0, 0);
    assert.deepEqual(todayInMalaysia(lateUtc), { year: 2026, month: 12, day: 7 });
    assert.equal(isOfAge({ year: 2008, month: 12, day: 7 }, lateUtc), true);
  });

  it("counts a 29 February birthday from 1 March in other years", () => {
    const feb28 = Date.UTC(2026, 1, 28, 4);
    const mar1 = Date.UTC(2026, 2, 1, 4);
    assert.equal(ageOn({ year: 2008, month: 2, day: 29 }, feb28), 17);
    assert.equal(ageOn({ year: 2008, month: 2, day: 29 }, mar1), 18);
  });

  it("matches the age the policies state", () => {
    assert.equal(MINIMUM_AGE, 18);
    assert.equal(POLICY_DEFAULTS.minimumAge, MINIMUM_AGE);
  });
});

describe("reading a typed birth date", () => {
  it("accepts a real date", () => {
    assert.deepEqual(parseBirthDate("1990-01-31", NOW), { year: 1990, month: 1, day: 31 });
    assert.deepEqual(parseBirthDate({ year: "1990", month: "1", day: "31" }, NOW), { year: 1990, month: 1, day: 31 });
  });

  it("refuses dates that don't exist, future dates and typos", () => {
    for (const bad of ["1990-02-30", "1990-13-01", "2027-01-01", "1890-01-01", "90-01-01", "", null, 19900101]) {
      assert.equal(parseBirthDate(bad, NOW), null, `${bad} must be refused`);
    }
  });
});

describe("the birth date in a MyKad number", () => {
  it("reads YYMMDD, with or without dashes", () => {
    assert.deepEqual(birthDateFromMyKad("900131-10-1234", NOW), { year: 1990, month: 1, day: 31 });
    assert.deepEqual(birthDateFromMyKad("100515101234", NOW), { year: 2010, month: 5, day: 15 });
  });

  it("finds a minor from the IC alone", () => {
    const b = birthDateFromMyKad("090101-14-5678", NOW)!;
    assert.equal(isOfAge(b, NOW), false);
  });

  it("ignores anything that isn't a valid MyKad", () => {
    for (const bad of ["A1234567", "901331101234", "12345", null, 900101101234]) {
      assert.equal(birthDateFromMyKad(bad, NOW), null, `${bad} must be ignored`);
    }
  });
});

describe("who may buy, bid and sell", () => {
  it("needs an 18-or-over answer", () => {
    assert.equal(isAdultMember({ ageConfirmedAt: 1 }), true);
    assert.equal(isAdultMember({}), false);
    assert.equal(isAdultMember(null), false);
    assert.equal(ageRefusal({ ageConfirmedAt: 1 }), null);
    assert.ok(ageRefusal({}));
  });

  it("lets an under-18 answer win over a confirmation", () => {
    const both = { ageConfirmedAt: 1, ageDeclinedAt: 2 };
    assert.equal(isAdultMember(both), false);
    assert.equal(isMinorMember(both), true);
    assert.match(ageRefusal(both)!, /18 or over/);
  });

  it("counts either answer as the onboarding step done", () => {
    assert.equal(hasAgeAnswer({ ageConfirmedAt: 1 }), true);
    assert.equal(hasAgeAnswer({ ageDeclinedAt: 1 }), true);
    assert.equal(hasAgeAnswer({}), false);
  });

  it("writes one answer and removes the other", () => {
    const DEL = Symbol("delete");
    assert.deepEqual(agePatch(true, "self", 5, DEL), { ageConfirmedAt: 5, ageDeclinedAt: DEL, ageSource: "self" });
    assert.deepEqual(agePatch(false, "kyc", 5, DEL), { ageConfirmedAt: DEL, ageDeclinedAt: 5, ageSource: "kyc" });
  });
});

describe("onboarding asks for it", () => {
  it("asks right after consent, and blocks until answered", () => {
    const s = onboardingState({ consentVersion: LEGAL_VERSION }, true);
    assert.equal(s.current, "age");
    assert.equal(s.blocking, "age");
  });

  it("asks existing members who never answered", () => {
    const s = onboardingState({ consentVersion: LEGAL_VERSION, deliveryName: "x" }, true);
    assert.ok(s.remaining.includes("age"));
  });

  it("never lets a minor be ready to buy", () => {
    const full = {
      deliveryName: "A",
      deliveryPhone: "0123456789",
      deliveryAddress1: "1 Jalan",
      deliveryPostcode: "47100",
      deliveryCity: "Puchong",
      deliveryState: "sgr",
    };
    assert.equal(readyToBuy({ ...full, ageConfirmedAt: 1 }, true), true);
    assert.equal(readyToBuy({ ...full, ageDeclinedAt: 1 }, true), false);
    assert.equal(readyToBuy(full, true), false);
  });

  it("closes buying, selling and messaging to minors, not browsing", () => {
    for (const p of ["/checkout", "/seller", "/seller/listings/new", "/messages/abc"]) {
      assert.equal(needsAdult(p), true, `${p} is adults only`);
    }
    for (const p of ["/", "/auctions/a1", "/collection", "/cards/x", "/seller-policy"]) {
      assert.equal(needsAdult(p), false, `${p} stays open`);
    }
  });

  it("keeps the restricted page off every gate so it can't loop", () => {
    assert.equal(isOnboardingExempt(AGE_RESTRICTED_PATH), true);
    assert.equal(needsAdult(AGE_RESTRICTED_PATH), false);
  });
});

describe("where the answer is kept and enforced", () => {
  it("keeps it in the private record, written only by the server", () => {
    for (const f of AGE_FIELDS) {
      assert.ok(isPrivateField(f), `${f} is private`);
      assert.ok((SERVER_PRIVATE_FIELDS as readonly string[]).includes(f), `${f} is server-only`);
    }
  });

  it("lets firestore.rules allow the fields but never from the owner", () => {
    const rules = read("firestore.rules");
    const priv = rules.slice(rules.indexOf("match /private/{docId}"), rules.indexOf("bankFieldsKept(uid);"));
    for (const f of AGE_FIELDS) {
      // Allowed to exist (hasOnly), and listed twice more as never set or changed.
      assert.equal(priv.split(`'${f}'`).length - 1, 3, `${f} must be in all three private lists`);
    }
  });

  it("makes the seller gate in firestore.rules check age", () => {
    const rules = read("firestore.rules");
    const gate = rules.slice(rules.indexOf("function kycGatePassed()"), rules.indexOf("function moderationListingFields()"));
    assert.match(gate, /isAdultMember\(request\.auth\.uid\)/);
    assert.match(gate, /ageDeclinedAt/);
  });

  it("refuses buying, paying and bidding on the server", () => {
    for (const f of [
      "server/api/orders/place.post.ts",
      "server/api/billplz/create-bill.post.ts",
      "server/api/auctions/bid.post.ts",
    ]) {
      assert.match(read(f), /ageRefusal\(/, `${f} must check age`);
    }
  });

  it("declines a Didit verification of someone under 18", () => {
    const hook = read("server/api/webhooks/didit.post.ts");
    assert.match(hook, /isOfAge\(birth, now\)/);
    assert.match(hook, /next = "declined"/);
  });
});
