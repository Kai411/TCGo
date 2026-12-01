// Brings the books (server/ledger/books.ts) up to date with what Firestore
// has decided: orders whose Buyer Protection has ended, payout batches and
// paid refunds. Firestore stays the source of truth until stage 3; this only
// records its decisions as ledger transactions.
//
// Safe to run any time and as often as wanted: every posting is idempotent.
// It stops after TIME_BUDGET_MS so it fits a Netlify function, and says
// `partial: true`; the next run carries on where it stopped.

import type { Firestore } from "firebase-admin/firestore";
import type { D1Like } from "~/server/ledger/db";
import {
  releaseOrder,
  requestPayout,
  payoutPaid,
  payoutFailed,
  refundPaid,
  postCollectionFees,
  issueReceipts,
  rmToSen,
  type BookOutcome,
} from "~/server/ledger/books";
import { PAYOUT_HOLD_MS, problemHoldsPayout, recordedFee, recordedPayout, recordedSst } from "~/shared/payouts";

const TIME_BUDGET_MS = 8000;

export interface SyncReport {
  days: number;
  partial: boolean;
  posted: Record<string, number>;
  skipped: { what: string; ref: string; reason: string }[];
  receiptsIssued: number;
  collectionFeesPosted: number;
}

/** Ignores "not_in_ledger": orders paid before the ledger started are expected to be missing. */
const QUIET = new Set(["not_in_ledger"]);

export const syncBooks = async (fs: Firestore, db: D1Like, opts: { days: number; now?: number }): Promise<SyncReport> => {
  const now = opts.now ?? Date.now();
  const started = Date.now();
  const since = now - opts.days * 864e5;
  const report: SyncReport = {
    days: opts.days,
    partial: false,
    posted: {},
    skipped: [],
    receiptsIssued: 0,
    collectionFeesPosted: 0,
  };
  const outOfTime = () => Date.now() - started > TIME_BUDGET_MS;
  const note = (what: string, ref: string, out: BookOutcome) => {
    if (out.result === "posted") report.posted[what] = (report.posted[what] ?? 0) + 1;
    else if (out.result === "skipped" && !QUIET.has(out.reason)) report.skipped.push({ what, ref, reason: out.reason });
    return out;
  };

  // Cheap, ledger-only steps first.
  report.receiptsIssued = await issueReceipts(db, now);
  report.collectionFeesPosted = await postCollectionFees(db, now);

  // Refunds before releases: a refunded order must not be released to the seller.
  const refunds = await fs.collection("refunds").where("status", "==", "paid").get();
  for (const d of refunds.docs) {
    if (outOfTime()) return { ...report, partial: true };
    const r = d.data() as any;
    const at = Number(r.paidAt) || Number(r.createdAt) || now;
    if (at < since || !r.orderId) continue;
    note("refund_paid", d.id, await refundPaid(
      db,
      { refundId: d.id, firestoreOrderId: String(r.orderId), amountSen: rmToSen(r.amount), feeKeptSen: rmToSen(r.fee), at },
      now,
    ));
  }

  // Buyer Protection ends once a delivered order has passed the hold with no
  // open problem or refund. Payout status doesn't matter here: an order
  // already in a payout was released when it became payable.
  // One range on deliveredAt needs no composite index; the rest is filtered here.
  const delivered = await fs.collection("compiledOrders").where("deliveredAt", ">=", since - PAYOUT_HOLD_MS).get();
  const released = new Set<string>();
  for (const d of delivered.docs) {
    if (outOfTime()) return { ...report, partial: true };
    const o = d.data() as any;
    if (o.status !== "delivered" || o.paymentMethod !== "billplz" || !o.deliveredAt) continue;
    const eligibleAt = Number(o.deliveredAt) + PAYOUT_HOLD_MS;
    if (eligibleAt > now) continue;
    if (problemHoldsPayout(o) || o.payoutStatus === "cancelled") continue;
    const out = note("order_released", d.id, await releaseOrder(
      db,
      {
        firestoreOrderId: d.id,
        sellerNetSen: rmToSen(recordedPayout(o)),
        platformFeeSen: rmToSen(recordedFee(o)),
        sstSen: rmToSen(recordedSst(o)),
        at: eligibleAt,
      },
      now,
    ));
    if (out.result !== "skipped") released.add(d.id);
  }

  const payouts = await fs.collection("payouts").where("requestedAt", ">=", since).get();
  const batches = payouts.docs
    .map((d) => ({ id: d.id, ...(d.data() as any) }))
    .sort((a, b) => Number(a.requestedAt) - Number(b.requestedAt));
  for (const b of batches) {
    if (outOfTime()) return { ...report, partial: true };
    const orderIds: string[] = Array.isArray(b.orderIds) ? b.orderIds : [];
    // A payout is only booked when every one of its orders was released;
    // otherwise the seller's payable would go below zero.
    const unreleased = orderIds.filter((id) => !released.has(id));
    if (unreleased.length) {
      const refs = unreleased.map((id) => fs.collection("compiledOrders").doc(id));
      const snaps = refs.length ? await fs.getAll(...refs) : [];
      let ok = true;
      for (const s of snaps) {
        const o = (s.data() ?? {}) as any;
        const at = Math.min(Number(b.requestedAt), o.deliveredAt ? Number(o.deliveredAt) + PAYOUT_HOLD_MS : Number(b.requestedAt));
        const out = note("order_released", s.id, await releaseOrder(
          db,
          {
            firestoreOrderId: s.id,
            // Frozen on the order when the payout was requested.
            sellerNetSen: rmToSen(o.sellerPayout ?? recordedPayout(o)),
            platformFeeSen: rmToSen(recordedFee(o)),
            sstSen: rmToSen(recordedSst(o)),
            at,
          },
          now,
        ));
        if (out.result === "skipped") ok = false;
        else released.add(s.id);
      }
      if (!ok) {
        report.skipped.push({ what: "payout_requested", ref: b.id, reason: "orders_not_in_ledger" });
        continue;
      }
    }
    const feeSen = rmToSen(b.withdrawalFee ?? 0);
    const grossSen = b.grossAmount != null ? rmToSen(b.grossAmount) : rmToSen(b.amount) + feeSen;
    const requested = note("payout_requested", b.id, await requestPayout(
      db,
      { payoutId: b.id, sellerUid: String(b.sellerUid), grossSen, withdrawalFeeSen: feeSen, at: Number(b.requestedAt) },
      now,
    ));
    if (requested.result === "skipped") continue;
    if (b.status === "paid") {
      note("payout_paid", b.id, await payoutPaid(
        db,
        {
          payoutId: b.id,
          sellerUid: String(b.sellerUid),
          amountSen: grossSen - feeSen,
          manual: !!b.manualReference || b.autoPayoutSupported === false,
          at: Number(b.paidAt) || now,
        },
        now,
      ));
    } else if (b.status === "failed") {
      note("payout_failed", b.id, await payoutFailed(
        db,
        { payoutId: b.id, reason: b.failureReason ?? null, at: Number(b.failedAt) || now },
        now,
      ));
    }
  }
  return report;
};
