// The books (server/ledger/books.ts): postings after payment, receipts, the
// balance check, reports and the Billplz statement check. Runs on libSQL (the
// engine Turso runs) with both migrations applied.

import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";

import { fromLibsql, type D1Like } from "~/server/ledger/db";
import { recordBillplzPayment } from "~/server/ledger/shadow";
import {
  BOOK_ACCOUNTS as A,
  releaseOrder, requestPayout, payoutPaid, payoutFailed, refundPaid, postCollectionFees, issueReceipts,
  checkBooks, accountSummary, journal, sellerStatement, parseStatementCsv, compareStatement, toCsv,
  owedTo, heldForOrder, postTxn, receiptNumber,
} from "~/server/ledger/books";

const MIGRATIONS = ["0001_init.sql", "0002_books.sql"].map((f) =>
  readFileSync(new URL(`../server/ledger/migrations/${f}`, import.meta.url), "utf8"),
);
const NOW = 1_763_700_000_000;
const DAY = 864e5;

const tmp = mkdtempSync(join(tmpdir(), "tcgo-books-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
let n = 0;

const open = async (): Promise<D1Like> => {
  const client = createClient({ url: `file:${join(tmp, `b${n++}.db`)}` });
  for (const m of MIGRATIONS) await client.executeMultiple(m);
  return fromLibsql(client as any);
};

const pay = (db: D1Like, firestoreId: string, opts: { billId?: string; totalSen?: number; shippingSen?: number; at?: number } = {}) => {
  const total = opts.totalSen ?? 5800;
  const shipping = opts.shippingSen ?? 800;
  const billId = opts.billId ?? `bill-${firestoreId}`;
  return recordBillplzPayment(
    db,
    {
      callback: { id: billId, paid: "true", paid_at: "2026-11-21 16:00:00 +0800", x_signature: "x" },
      paidSen: total,
      order: {
        firestoreId, source: "cart", buyerUid: "buyer-1", sellerUid: "seller-1",
        items: [{ listingId: `card-${firestoreId}`, cardName: "Pikachu", unitPriceSen: total - shipping }],
        subtotalSen: total - shipping, shippingSen: shipping, totalSen: total, deliveryAddress: {},
        feeRateBp: 200, platformFeeSen: 100, sstSen: 0, sellerNetSen: total - shipping - 100 + shipping,
      },
    },
    opts.at ?? NOW,
  );
};

describe("books", () => {
  let db: D1Like;
  beforeEach(async () => {
    db = await open();
  });

  it("follows an order from payment to a paid payout, and the books balance", async () => {
    await pay(db, "o1");
    const rel = await releaseOrder(db, { firestoreOrderId: "o1", sellerNetSen: 5700, platformFeeSen: 100, sstSen: 0, at: NOW + DAY }, NOW);
    assert.deepEqual(rel, { result: "posted" });
    assert.equal(await owedTo(db, A.sellerPayable, "seller-1"), 5700);

    assert.deepEqual(await requestPayout(db, { payoutId: "p1", sellerUid: "seller-1", grossSen: 5700, withdrawalFeeSen: 125, at: NOW + 2 * DAY }, NOW), { result: "posted" });
    assert.equal(await owedTo(db, A.sellerPayable, "seller-1"), 0);
    assert.equal(await owedTo(db, A.payoutInTransit, "seller-1"), 5575);

    assert.deepEqual(await payoutPaid(db, { payoutId: "p1", sellerUid: "seller-1", amountSen: 5575, manual: false, at: NOW + 3 * DAY }, NOW), { result: "posted" });
    assert.equal(await postCollectionFees(db, NOW), 1);

    const books = await checkBooks(db);
    assert.equal(books.ok, true, JSON.stringify(books.problems));
    const bal = Object.fromEntries(books.trialBalance.map((r) => [r.code, r.balanceSen]));
    assert.equal(bal["liability:buyer_protection_held"], 0);
    assert.equal(bal["liability:payout_in_transit"], 0);
    assert.equal(bal["revenue:commission"], -100);
    assert.equal(bal["revenue:withdrawal_fee"], -125);
    assert.equal(bal["expense:gateway_fees"], 250); // one collection, one payout
    assert.equal(bal["asset:billplz_receivable"], 5800 - 5575);
  });

  it("posts nothing twice", async () => {
    await pay(db, "o1");
    const input = { firestoreOrderId: "o1", sellerNetSen: 5700, platformFeeSen: 100, sstSen: 0, at: NOW };
    await releaseOrder(db, input, NOW);
    assert.deepEqual(await releaseOrder(db, input, NOW), { result: "exists" });
    await requestPayout(db, { payoutId: "p1", sellerUid: "seller-1", grossSen: 5700, withdrawalFeeSen: 125, at: NOW }, NOW);
    assert.deepEqual(await requestPayout(db, { payoutId: "p1", sellerUid: "seller-1", grossSen: 5700, withdrawalFeeSen: 125, at: NOW }, NOW), { result: "exists" });
    assert.equal(await postCollectionFees(db, NOW), 1);
    assert.equal(await postCollectionFees(db, NOW), 0);
    assert.equal(await issueReceipts(db, NOW), 1);
    assert.equal(await issueReceipts(db, NOW), 0);
  });

  it("splits what TCGo keeps into consolidation fee and postage", async () => {
    // Paid 58.00 + 1.25 join fee: the shadow books the 1.25 as join_fee_sen.
    await recordBillplzPayment(db, {
      callback: { id: "b-j", paid: "true", paid_at: "x" }, paidSen: 5925,
      order: {
        firestoreId: "oj", source: "cart", buyerUid: "b", sellerUid: "seller-1",
        items: [{ listingId: "c", cardName: "C", unitPriceSen: 5000 }], subtotalSen: 5000, shippingSen: 800, totalSen: 5925,
        deliveryAddress: {}, feeRateBp: 200, platformFeeSen: 100, sstSen: 8, sellerNetSen: 4892,
      },
    }, NOW);
    // TCGo bought the label, so the seller gets the card price less fee and SST; postage stays.
    await releaseOrder(db, { firestoreOrderId: "oj", sellerNetSen: 4892, platformFeeSen: 100, sstSen: 8, at: NOW }, NOW);
    const bal = Object.fromEntries((await checkBooks(db)).trialBalance.map((r) => [r.code, r.balanceSen]));
    assert.equal(bal["revenue:consolidation_fee"], -125);
    assert.equal(bal["revenue:postage"], -800);
    assert.equal(bal["liability:sst_payable"], -8);
    assert.equal(bal["liability:seller_payable"], -4892);
  });

  it("refuses a release bigger than what is held", async () => {
    await pay(db, "o1");
    const out = await releaseOrder(db, { firestoreOrderId: "o1", sellerNetSen: 6000, platformFeeSen: 100, sstSen: 0, at: NOW }, NOW);
    assert.equal(out.result, "skipped");
    assert.equal(await heldForOrder(db, (await db.prepare("SELECT id FROM orders").first<{ id: string }>())!.id), 5800);
  });

  it("skips orders the ledger never saw", async () => {
    const out = await releaseOrder(db, { firestoreOrderId: "old", sellerNetSen: 1, platformFeeSen: 0, sstSen: 0, at: NOW }, NOW);
    assert.deepEqual(out, { result: "skipped", reason: "not_in_ledger" });
  });

  it("won't book a payout bigger than the seller is owed", async () => {
    await pay(db, "o1");
    await releaseOrder(db, { firestoreOrderId: "o1", sellerNetSen: 5700, platformFeeSen: 100, sstSen: 0, at: NOW }, NOW);
    const out = await requestPayout(db, { payoutId: "p1", sellerUid: "seller-1", grossSen: 9000, withdrawalFeeSen: 125, at: NOW }, NOW);
    assert.equal(out.result, "skipped");
  });

  it("reverses a failed payout, and the seller is owed again", async () => {
    await pay(db, "o1");
    await releaseOrder(db, { firestoreOrderId: "o1", sellerNetSen: 5700, platformFeeSen: 100, sstSen: 0, at: NOW }, NOW);
    await requestPayout(db, { payoutId: "p1", sellerUid: "seller-1", grossSen: 5700, withdrawalFeeSen: 125, at: NOW }, NOW);
    assert.deepEqual(await payoutFailed(db, { payoutId: "p1", reason: "Bank rejected", at: NOW + DAY }, NOW), { result: "posted" });
    assert.equal(await owedTo(db, A.sellerPayable, "seller-1"), 5700);
    assert.equal(await owedTo(db, A.payoutInTransit, "seller-1"), 0);
    // A failed payout can't then be paid.
    assert.equal((await payoutPaid(db, { payoutId: "p1", sellerUid: "seller-1", amountSen: 5575, manual: false, at: NOW }, NOW)).result, "skipped");
    const rev = await db.prepare("SELECT reverses FROM ledger_transactions WHERE kind = 'payout_failed'").first<{ reverses: string }>();
    assert.ok(rev?.reverses);
    assert.equal((await checkBooks(db)).ok, true);
  });

  it("books a refund with a fee kept, and then won't release the order", async () => {
    await pay(db, "o1");
    assert.deepEqual(await refundPaid(db, { refundId: "o1", firestoreOrderId: "o1", amountSen: 5300, feeKeptSen: 500, at: NOW }, NOW), { result: "posted" });
    const bal = Object.fromEntries((await checkBooks(db)).trialBalance.map((r) => [r.code, r.balanceSen]));
    assert.equal(bal["liability:buyer_protection_held"], 0);
    assert.equal(bal["revenue:cancellation_fee"], -500);
    assert.equal(bal["expense:gateway_fees"], 125);
    const rel = await releaseOrder(db, { firestoreOrderId: "o1", sellerNetSen: 5700, platformFeeSen: 100, sstSen: 0, at: NOW }, NOW);
    assert.deepEqual(rel, { result: "skipped", reason: "nothing_held" });
    assert.equal((await refundPaid(db, { refundId: "again", firestoreOrderId: "o1", amountSen: 100, feeKeptSen: 0, at: NOW }, NOW)).result, "skipped");
  });

  it("numbers receipts in the order payments were paid", async () => {
    await pay(db, "late", { at: NOW + 1000 });
    await pay(db, "early", { at: NOW });
    assert.equal(await issueReceipts(db, NOW), 2);
    const { results } = await db
      .prepare("SELECT r.number, o.legacy_firestore_id AS id FROM receipts r JOIN orders o ON o.id = r.order_id ORDER BY r.number")
      .all<{ number: number; id: string }>();
    assert.deepEqual(results.map((r) => r.id), ["early", "late"]);
    assert.equal(receiptNumber(results[0]!.number), "TCGO-R-000001");
    await assert.rejects(db.prepare("DELETE FROM receipts").run(), /ledger_append_only/);
  });

  it("flags a seller paid more than they were owed", async () => {
    await pay(db, "o1");
    await postTxn(db, { kind: "test", sourceKey: "t1", occurredAt: NOW }, [
      { account: A.sellerPayable, party: "seller-1", sen: 1000 },
      { account: A.billplzReceivable, sen: -1000 },
    ], NOW);
    const books = await checkBooks(db);
    assert.equal(books.ok, false);
    assert.ok(books.problems.some((p) => p.code === "liability_overdrawn"));
  });

  it("refuses an unbalanced posting before touching the database", async () => {
    await assert.rejects(
      postTxn(db, { kind: "test", sourceKey: "bad", occurredAt: NOW }, [
        { account: A.commission, sen: -100 },
        { account: A.billplzReceivable, sen: 99 },
      ], NOW),
      /doesn't balance/,
    );
  });

  it("reports a period: opening, movements, closing, profit; journal with receipts; seller statement", async () => {
    await pay(db, "o1", { at: NOW - 10 * DAY });
    await releaseOrder(db, { firestoreOrderId: "o1", sellerNetSen: 5700, platformFeeSen: 100, sstSen: 0, at: NOW - 5 * DAY }, NOW);
    await requestPayout(db, { payoutId: "p1", sellerUid: "seller-1", grossSen: 5700, withdrawalFeeSen: 125, at: NOW }, NOW);
    await issueReceipts(db, NOW);

    const s = await accountSummary(db, NOW - 7 * DAY, NOW + DAY);
    const held = s.accounts.find((a) => a.code === "liability:buyer_protection_held")!;
    assert.equal(held.openingSen, -5800);
    assert.equal(held.debitSen, 5800);
    assert.equal(held.closingSen, 0);
    assert.equal(s.revenueSen, 225); // commission + withdrawal fee
    assert.equal(s.profitSen, 225);

    const j = await journal(db, NOW - 30 * DAY, NOW + DAY);
    const captured = j.filter((r) => r.kind === "payment_captured");
    assert.equal(captured.length, 2);
    assert.ok(captured.every((r) => r.receipt === 1 && r.firestoreOrderId === "o1"));

    const st = await sellerStatement(db, "seller-1", NOW - 7 * DAY, NOW + DAY);
    assert.deepEqual(st.opening, { heldSen: 5800, payableSen: 0, inTransitSen: 0 });
    assert.deepEqual(st.closing, { heldSen: 0, payableSen: 0, inTransitSen: 5575 });
  });

  it("checks a Billplz statement against the ledger", async () => {
    await pay(db, "o1", { billId: "b1" });
    await pay(db, "o2", { billId: "b2" });
    const csv = [
      "ID,Collection,Paid Amount,State",
      "b1,col,58.00,paid",
      "b2,col,\"57,00\",paid",
      "b3,col,10.00,paid",
      "b4,col,10.00,due",
    ].join("\n");
    const parsed = parseStatementCsv(csv);
    assert.equal(parsed.error, undefined);
    const r = await compareStatement(db, parsed.rows, NOW - DAY, NOW + DAY);
    assert.equal(r.agrees, false);
    assert.deepEqual(r.missingInLedger.map((m) => m.billId), ["b3"]);
    assert.deepEqual(r.amountMismatch.map((m) => m.billId), ["b2"]);
    assert.equal(r.missingInStatement.length, 0);
    assert.ok(parseStatementCsv("foo,bar\n1,2").error);
  });

  it("keeps CSV cells from running as spreadsheet formulas", () => {
    assert.equal(toCsv(["a", "b"], [["=HYPERLINK(1)", -5]]), "a,b\r\n'=HYPERLINK(1),-5\r\n");
  });
});
