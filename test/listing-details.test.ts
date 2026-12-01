// The shared spec table for shop listings and auctions.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import { listingDetailRows, listingSubtitle } from "~/shared/listing-details";

describe("listing details", () => {
  it("puts set and number under the title, not in the table", () => {
    const s = { cardSet: "Black and White", cardNumber: "115/114", condition: "Near Mint (NM)" };
    assert.equal(listingSubtitle(s), "Black and White · 115/114");
    assert.deepEqual(listingDetailRows(s).map((r) => r.label), ["Condition", "Language"]);
  });

  it("shows grade and cert for graded cards, condition first otherwise", () => {
    const rows = listingDetailRows({ productType: "Graded", gradingProvider: "PSA", grade: "10", certNumber: "123", rarity: "Rare" });
    assert.deepEqual(rows.slice(0, 3), [
      { label: "Grade", value: "PSA 10" },
      { label: "Cert number", value: "123" },
      { label: "Rarity", value: "Rare" },
    ]);
  });

  it("uses the custom grader name and skips empty fields", () => {
    const rows = listingDetailRows({ productType: "Graded", gradingProvider: "Others", customGradingProvider: "TAG", grade: "9", variant: "  " });
    assert.equal(rows[0].value, "TAG 9");
    assert.ok(!rows.some((r) => r.label === "Variant"));
  });

  it("defaults language to EN and adds pickup", () => {
    const rows = listingDetailRows({ pickupAvailable: true });
    assert.deepEqual(rows, [{ label: "Language", value: "EN" }, { label: "Pickup", value: "Available" }]);
  });

  it("subtitle copes with a missing half", () => {
    assert.equal(listingSubtitle({ cardSet: "151" }), "151");
    assert.equal(listingSubtitle({}), "");
  });
});
