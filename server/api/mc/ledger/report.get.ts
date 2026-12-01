// The books' reports, as JSON for Mint Condition > Books or as CSV for the
// accountant (&format=csv).
//
//   ?kind=summary&from=2026-11-01&to=2026-11-30   each account: opening, debits, credits, closing
//   ?kind=journal&from=…&to=…                     every entry, with receipt numbers
//   ?kind=seller&uid=<seller uid>&from=…&to=…     one seller's held, owed and in-transit money
//   ?kind=receipts&from=…&to=…                    receipt numbers issued for payments in the period
//
// Dates are Malaysia calendar dates; `to` is included. Default: this month so far.

import { requireStaff } from "~/server/utils/staff-auth";
import { requireLedger, booksError } from "~/server/utils/ledger-books-db";
import { periodFrom, mytDateTime } from "~/server/utils/ledger-period";
import { accountSummary, journal, sellerStatement, receiptNumber, senToRm, toCsv } from "~/server/ledger/books";

export default defineEventHandler(async (event) => {
  await requireStaff(event, "finance.view");
  const q = getQuery(event);
  const kind = String(q.kind || "summary");
  const csv = q.format === "csv";
  const p = periodFrom(q);
  const db = requireLedger();

  const send = (name: string, headers: string[], rows: unknown[][]) => {
    setHeader(event, "content-type", "text/csv; charset=utf-8");
    setHeader(event, "content-disposition", `attachment; filename="tcgo-${name}-${p.from}-to-${p.to}.csv"`);
    return toCsv(headers, rows);
  };

  try {
    if (kind === "summary") {
      const s = await accountSummary(db, p.fromMs, p.toMs);
      if (!csv) return { period: p, ...s };
      return send("summary", ["account", "kind", "opening_rm", "debit_rm", "credit_rm", "closing_rm"],
        s.accounts.map((a) => [a.code, a.kind, senToRm(a.openingSen), senToRm(a.debitSen), senToRm(a.creditSen), senToRm(a.closingSen)]));
    }
    if (kind === "journal") {
      const rows = await journal(db, p.fromMs, p.toMs);
      if (!csv) return { period: p, rows: rows.slice(0, 500), total: rows.length };
      return send("journal",
        ["date_myt", "kind", "account", "debit_rm", "credit_rm", "party_uid", "order_id", "receipt", "reference", "source_key", "memo"],
        rows.map((r) => [
          mytDateTime(r.occurredAt), r.kind, r.account,
          r.amountSen > 0 ? senToRm(r.amountSen) : "", r.amountSen < 0 ? senToRm(-r.amountSen) : "",
          r.party, r.firestoreOrderId, r.receipt != null ? receiptNumber(r.receipt) : "", r.externalRef, r.sourceKey, r.memo,
        ]));
    }
    if (kind === "seller") {
      const uid = typeof q.uid === "string" ? q.uid.trim() : "";
      if (!uid || uid.length > 128) throw createError({ statusCode: 400, message: "Give the seller's user id (uid)." });
      const s = await sellerStatement(db, uid, p.fromMs, p.toMs);
      if (!csv) return { period: p, ...s };
      return send(`seller-${uid.slice(0, 12)}`,
        ["date_myt", "kind", "account", "change_owed_to_seller_rm", "order_id", "reference"],
        [
          ["opening", "", "held / payable / in transit", `${senToRm(s.opening.heldSen)} / ${senToRm(s.opening.payableSen)} / ${senToRm(s.opening.inTransitSen)}`, "", ""],
          ...s.lines.map((l) => [mytDateTime(l.occurredAt), l.kind, l.account, senToRm(l.owedChangeSen), l.firestoreOrderId, l.externalRef]),
          ["closing", "", "held / payable / in transit", `${senToRm(s.closing.heldSen)} / ${senToRm(s.closing.payableSen)} / ${senToRm(s.closing.inTransitSen)}`, "", ""],
        ]);
    }
    if (kind === "receipts") {
      const { results } = await db
        .prepare(
          `SELECT r.number, r.amount_sen AS amountSen, r.paid_at AS paidAt, o.legacy_firestore_id AS orderId,
                  o.buyer_uid AS buyerUid, o.seller_uid AS sellerUid, p.provider_bill_id AS billId
             FROM receipts r JOIN orders o ON o.id = r.order_id JOIN payments p ON p.id = r.payment_id
            WHERE r.paid_at >= ? AND r.paid_at < ? ORDER BY r.number LIMIT 20000`,
        )
        .bind(p.fromMs, p.toMs)
        .all<{ number: number; amountSen: number; paidAt: number; orderId: string; buyerUid: string; sellerUid: string; billId: string }>();
      if (!csv) return { period: p, receipts: results.slice(0, 500).map((r) => ({ ...r, receipt: receiptNumber(r.number) })), total: results.length };
      return send("receipts", ["receipt", "paid_myt", "amount_rm", "order_id", "billplz_bill", "buyer_uid", "seller_uid"],
        results.map((r) => [receiptNumber(r.number), mytDateTime(r.paidAt), senToRm(r.amountSen), r.orderId, r.billId, r.buyerUid, r.sellerUid]));
    }
  } catch (e: any) {
    if (e?.statusCode) throw e;
    booksError(e);
  }
  throw createError({ statusCode: 400, message: "kind must be summary, journal, seller or receipts" });
});
