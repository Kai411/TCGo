// The shop and auctions filter panels share these helpers so their labels,
// sort order and game counts can't drift apart.

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  countByGame,
  priceBounds,
  priceRangeLabel,
  shortCondition,
  sortOptionsFor,
} from "~/shared/listing-filters";

describe("listing filters", () => {
  it("puts each page's default sort first", () => {
    assert.equal(sortOptionsFor("card")[0]!.value, "newest");
    assert.equal(sortOptionsFor("auction")[0]!.value, "ending-soon");
    const card = sortOptionsFor("card").map((o) => o.value);
    assert.ok(!card.includes("ending-soon") && !card.includes("most-bids"));
  });

  it("counts games with All first and untagged listings as Pokemon", () => {
    const counts = countByGame([
      { tcgType: "One Piece" },
      {},
      { tcgType: "Pokemon" },
      { tcgType: "" },
    ]);
    assert.deepEqual(counts, [
      { type: "All", count: 4 },
      { type: "Pokemon", count: 3 },
      { type: "One Piece", count: 1 },
    ]);
    assert.deepEqual(countByGame([]), [{ type: "All", count: 0 }]);
  });

  it("reads a reversed price range as the range between the two", () => {
    assert.deepEqual(priceBounds(50, 10), { lo: 10, hi: 50 });
    assert.deepEqual(priceBounds(10, 50), { lo: 10, hi: 50 });
    assert.deepEqual(priceBounds(null, 50), { lo: null, hi: 50 });
    assert.equal(priceRangeLabel(50, 10), "RM 10–50");
    assert.equal(priceRangeLabel(20, null), "RM 20+");
    assert.equal(priceRangeLabel(null, 30), "Up to RM 30");
  });

  it("shortens conditions to their code", () => {
    assert.equal(shortCondition("Near Mint (NM)"), "NM");
    assert.equal(shortCondition("Sealed"), "Sealed");
  });
});
