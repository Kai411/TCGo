// Shared Dex card links: the words and the picture a chat app shows.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";

import { dexShareMeta, parseDexProductId } from "../shared/dex-share.ts";
import { pickUsdPrice } from "../shared/price-pick.ts";
import { renderDexOgImage, OG_WIDTH, OG_HEIGHT } from "../server/utils/dex-og-image.ts";

describe("dexShareMeta", () => {
  it("titles the card with its set and quotes the price", () => {
    const meta = dexShareMeta({
      name: "Squirtle - 170/165",
      number: "170/165",
      setName: "SV: Scarlet & Violet 151",
      rarity: "Illustration Rare",
      priceMyr: 330.55,
    });
    assert.equal(meta.title, "Squirtle - 170/165 · SV: Scarlet & Violet 151");
    assert.equal(meta.description, "RM 330.55 market price on TCGo Dex · Illustration Rare");
  });

  it("adds the number when the name lacks it, and copes without a price", () => {
    const meta = dexShareMeta({ name: "Pikachu", number: "25/102", setName: "Base Set", priceMyr: null });
    assert.equal(meta.title, "Pikachu #25/102 · Base Set");
    assert.equal(meta.description, "Price history on TCGo Dex");
  });
});

describe("parseDexProductId", () => {
  it("reads plain ids and image file names only", () => {
    assert.equal(parseDexProductId("502549"), 502549);
    assert.equal(parseDexProductId("502549.jpg"), 502549);
    assert.equal(parseDexProductId("502549.gif"), null);
    assert.equal(parseDexProductId("../etc"), null);
    assert.equal(parseDexProductId(undefined), null);
  });
});

describe("pickUsdPrice", () => {
  it("prefers Holofoil, then any subtype with a market value", () => {
    assert.equal(pickUsdPrice({ Normal: { market: 2 }, Holofoil: { market: 9 } })?.market, 9);
    assert.equal(pickUsdPrice({ Odd: { market: 4 } })?.subtype, "Odd");
    // A mid (asking) price alone is not a market price.
    assert.equal(pickUsdPrice({ Holofoil: { market: null, mid: 186.61 } }), null);
    assert.equal(pickUsdPrice({ Holofoil: { market: null, mid: 9 }, Normal: { market: 2 } })?.subtype, "Normal");
    assert.equal(pickUsdPrice({ Holofoil: { market: null } }), null);
    assert.equal(pickUsdPrice(null), null);
  });
});

describe("renderDexOgImage", () => {
  it("draws a 1200x630 JPEG from card art and the wordmark", async () => {
    const art = await sharp({
      create: { width: 430, height: 600, channels: 3, background: { r: 40, g: 120, b: 200 } },
    })
      .jpeg()
      .toBuffer();
    const logo = readFileSync(new URL("../server/assets/og/tcgo-wordmark-white.png", import.meta.url));
    const out = await renderDexOgImage(art, logo);
    const meta = await sharp(out).metadata();
    assert.equal(meta.format, "jpeg");
    assert.equal(meta.width, OG_WIDTH);
    assert.equal(meta.height, OG_HEIGHT);
  });
});
