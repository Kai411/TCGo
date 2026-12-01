// The books: everything that happens to an order's money after the payment
// lands, plus receipts, reports and the "do the books balance" check.
//
// Stage 1 (shadow.ts) posts the payment: the whole amount goes into
// liability:buyer_protection_held for the seller. This file posts the rest:
//
//   order_released    Buyer Protection ends (delivered + hold, no open problem).
//                     The held amount splits into what the seller is owed and
//                     what TCGo keeps (commission, SST, consolidation fee,
//                     postage on labels TCGo bought).
//   payout_requested  The seller asks for their money: seller_payable moves to
//                     payout_in_transit, less the withdrawal fee.
//   payout_paid       The bank confirms (or staff record a manual transfer).
//   payout_failed     A reversing transaction of payout_requested. Nothing is
//                     ever edited: a correction is always a new transaction.
//   refund_paid       A refund leaves Buyer Protection; any fee kept is revenue.
//   billplz_fee       RM 1.25 per collection and per Payment Order, charged to
//                     Billplz's prepaid credit.
//
// Firestore still decides all of these (stage 3 moves that here). The sync in
// server/utils/ledger-books.ts reads Firestore and calls these functions; each
// one is idempotent through ledger_transactions.source_key, so running the
// sync twice, or two at once, posts nothing twice.
//
// Amounts are integer sen. Entries are + debit, - credit (migration 0001).

import type { D1Like, D1StatementLike } from "./db.ts";

export const BOOK_ACCOUNTS = {
  billplzReceivable: 1,
  holdingBank: 2,
  buyerProtectionHeld: 5,
  sellerPayable: 6,
  payoutInTransit: 7,
  refundPayable: 8,
  sstPayable: 9,
  commission: 10,
  postage: 11,
  cancellationFee: 12,
  withdrawalFee: 13,
  gatewayFees: 14,
  billplzCredit: 16,
  consolidationFee: 17,
} as const;

/** Billplz Basic: RM 1.25 per FPX collection and per Payment Order (shared/finance.ts). */
export const BILLPLZ_FEE_SEN = 125;

export const rmToSen = (rm: unknown): number => {
  const n = Number(rm);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};

export const receiptNumber = (n: number) => `TCGO-R-${String(n).padStart(6, "0")}`;

// ── Posting ──────────────────────────────────────────────────────────

export interface Line {
  account: number;
  party?: string | null;
  orderId?: string | null;
  sen: number;
}

export interface TxnHeader {
  kind: string;
  sourceKey: string;
  orderId?: string | null;
  externalRef?: string | null;
  memo?: string | null;
  reverses?: string | null;
  occurredAt: number;
}

export type PostResult = "posted" | "exists";

const UNIQUE_SOURCE = /UNIQUE constraint failed: ledger_transactions\.source_key/;

const txnBySource = (db: D1Like, sourceKey: string) =>
  db.prepare("SELECT id FROM ledger_transactions WHERE source_key = ?").bind(sourceKey).first<{ id: string }>();

/**
 * Post one balanced transaction in one batch. Lines of zero are dropped. A
 * transaction already posted under the same source key is left alone.
 */
export const postTxn = async (
  db: D1Like,
  txn: TxnHeader,
  lines: Line[],
  now: number,
  newId: () => string = () => crypto.randomUUID(),
): Promise<PostResult> => {
  const real = lines.filter((l) => l.sen !== 0);
  for (const l of real) {
    if (!Number.isInteger(l.sen)) throw new Error(`posting ${txn.sourceKey}: amount ${l.sen} is not whole sen`);
  }
  if (real.length < 2) throw new Error(`posting ${txn.sourceKey} needs at least two lines`);
  if (real.reduce((t, l) => t + l.sen, 0) !== 0) throw new Error(`posting ${txn.sourceKey} doesn't balance`);
  if (await txnBySource(db, txn.sourceKey)) return "exists";

  const id = newId();
  const s: D1StatementLike[] = [
    db
      .prepare(
        `INSERT INTO ledger_transactions (id, kind, source_key, order_id, reverses, memo, external_ref, occurred_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(id, txn.kind, txn.sourceKey, txn.orderId ?? null, txn.reverses ?? null, txn.memo ?? null,
        txn.externalRef ?? null, txn.occurredAt),
  ];
  for (const l of real) {
    s.push(
      db
        .prepare(
          `INSERT INTO ledger_entries (txn_id, account_id, party_uid, order_id, amount_sen, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, l.account, l.party ?? null, l.orderId ?? null, l.sen, now),
    );
  }
  s.push(
    db
      .prepare(`INSERT INTO assert_balanced SELECT COALESCE(SUM(amount_sen), 0) = 0 FROM ledger_entries WHERE txn_id = ?`)
      .bind(id),
  );
  try {
    await db.batch(s);
  } catch (e: any) {
    if (UNIQUE_SOURCE.test(String(e?.message ?? e))) return "exists";
    throw e;
  }
  return "posted";
};

// ── Lookups ──────────────────────────────────────────────────────────

interface LedgerOrder {
  id: string;
  seller_uid: string;
  buyer_uid: string;
  join_fee_sen: number;
  total_sen: number;
}

const ledgerOrder = (db: D1Like, firestoreId: string) =>
  db
    .prepare(
      `SELECT id, seller_uid, buyer_uid, join_fee_sen, total_sen FROM orders WHERE legacy_firestore_id = ?`,
    )
    .bind(firestoreId)
    .first<LedgerOrder>();

/** What Buyer Protection still holds for one order, in sen (a credit balance, shown positive). */
export const heldForOrder = async (db: D1Like, orderId: string): Promise<number> => {
  const r = await db
    .prepare(`SELECT COALESCE(SUM(amount_sen), 0) AS s FROM ledger_entries WHERE account_id = ? AND order_id = ?`)
    .bind(BOOK_ACCOUNTS.buyerProtectionHeld, orderId)
    .first<{ s: number }>();
  return 0 - Number(r?.s ?? 0);
};

/** What one party is owed on one liability account, in sen (positive = owed to them). */
export const owedTo = async (db: D1Like, account: number, party: string): Promise<number> => {
  const r = await db
    .prepare(`SELECT COALESCE(SUM(amount_sen), 0) AS s FROM ledger_entries WHERE account_id = ? AND party_uid = ?`)
    .bind(account, party)
    .first<{ s: number }>();
  return 0 - Number(r?.s ?? 0);
};

// ── Postings after payment ───────────────────────────────────────────

export type BookOutcome =
  | { result: "posted" | "exists" }
  | { result: "skipped"; reason: string };

const skipped = (reason: string): BookOutcome => ({ result: "skipped", reason });

export interface ReleaseInput {
  firestoreOrderId: string;
  /** What the seller gets for this order (Firestore sellerPayout), in sen. */
  sellerNetSen: number;
  platformFeeSen: number;
  sstSen: number;
  at: number;
}

/**
 * Buyer Protection ends for an order: its held amount becomes the seller's
 * payable plus TCGo's share. Whatever is left after the seller's net,
 * commission and SST is the consolidation fee (up to the order's join fee),
 * then postage TCGo kept for a label it bought.
 */
export const releaseOrder = async (
  db: D1Like,
  input: ReleaseInput,
  now: number,
  newId?: () => string,
): Promise<BookOutcome> => {
  const o = await ledgerOrder(db, input.firestoreOrderId);
  if (!o) return skipped("not_in_ledger");
  const sourceKey = `order_released:${o.id}`;
  if (await txnBySource(db, sourceKey)) return { result: "exists" };
  const held = await heldForOrder(db, o.id);
  if (held <= 0) return skipped("nothing_held");
  const rest = held - input.sellerNetSen - input.platformFeeSen - input.sstSen;
  if (input.sellerNetSen < 0 || input.platformFeeSen < 0 || input.sstSen < 0 || rest < 0) {
    return skipped(`amounts_exceed_held:${held}`);
  }
  const consolidation = Math.min(Number(o.join_fee_sen) || 0, rest);
  const postage = rest - consolidation;
  const A = BOOK_ACCOUNTS;
  const result = await postTxn(
    db,
    { kind: "order_released", sourceKey, orderId: o.id, externalRef: input.firestoreOrderId, occurredAt: input.at },
    [
      { account: A.buyerProtectionHeld, party: o.seller_uid, orderId: o.id, sen: held },
      { account: A.sellerPayable, party: o.seller_uid, orderId: o.id, sen: -input.sellerNetSen },
      { account: A.commission, orderId: o.id, sen: -input.platformFeeSen },
      { account: A.sstPayable, orderId: o.id, sen: -input.sstSen },
      { account: A.consolidationFee, orderId: o.id, sen: -consolidation },
      { account: A.postage, orderId: o.id, sen: -postage },
    ],
    now,
    newId,
  );
  return { result };
};

export interface PayoutInput {
  payoutId: string;
  sellerUid: string;
  /** Sum of the orders' payouts, before the withdrawal fee. */
  grossSen: number;
  withdrawalFeeSen: number;
  at: number;
}

export const requestPayout = async (
  db: D1Like,
  input: PayoutInput,
  now: number,
  newId?: () => string,
): Promise<BookOutcome> => {
  const sourceKey = `payout_requested:${input.payoutId}`;
  if (await txnBySource(db, sourceKey)) return { result: "exists" };
  const amount = input.grossSen - input.withdrawalFeeSen;
  if (input.grossSen <= 0 || amount <= 0 || input.withdrawalFeeSen < 0) return skipped("bad_amounts");
  const payable = await owedTo(db, BOOK_ACCOUNTS.sellerPayable, input.sellerUid);
  if (payable < input.grossSen) return skipped(`seller_payable_short:${payable}`);
  const A = BOOK_ACCOUNTS;
  const result = await postTxn(
    db,
    { kind: "payout_requested", sourceKey, externalRef: input.payoutId, occurredAt: input.at },
    [
      { account: A.sellerPayable, party: input.sellerUid, sen: input.grossSen },
      { account: A.payoutInTransit, party: input.sellerUid, sen: -amount },
      { account: A.withdrawalFee, sen: -input.withdrawalFeeSen },
    ],
    now,
    newId,
  );
  return { result };
};

export const payoutPaid = async (
  db: D1Like,
  input: { payoutId: string; sellerUid: string; amountSen: number; manual: boolean; at: number },
  now: number,
  newId?: () => string,
): Promise<BookOutcome> => {
  const sourceKey = `payout_paid:${input.payoutId}`;
  if (await txnBySource(db, sourceKey)) return { result: "exists" };
  if (!(await txnBySource(db, `payout_requested:${input.payoutId}`))) return skipped("not_requested");
  if (await txnBySource(db, `payout_failed:${input.payoutId}`)) return skipped("already_failed");
  const A = BOOK_ACCOUNTS;
  const result = await postTxn(
    db,
    {
      kind: "payout_paid",
      sourceKey,
      externalRef: input.payoutId,
      memo: input.manual ? "manual bank transfer" : null,
      occurredAt: input.at,
    },
    [
      { account: A.payoutInTransit, party: input.sellerUid, sen: input.amountSen },
      // A manual transfer leaves TCGo's own bank account; a Payment Order
      // leaves the money Billplz holds for us.
      { account: input.manual ? A.holdingBank : A.billplzReceivable, sen: -input.amountSen },
    ],
    now,
    newId,
  );
  if (!input.manual) await billplzFee(db, `payout:${input.payoutId}`, input.at, now, newId);
  return { result };
};

/** A failed payout: reverse its request so the seller is owed the money again. */
export const payoutFailed = async (
  db: D1Like,
  input: { payoutId: string; reason?: string | null; at: number },
  now: number,
  newId?: () => string,
): Promise<BookOutcome> => {
  const sourceKey = `payout_failed:${input.payoutId}`;
  if (await txnBySource(db, sourceKey)) return { result: "exists" };
  const requested = await txnBySource(db, `payout_requested:${input.payoutId}`);
  if (!requested) return skipped("not_requested");
  if (await txnBySource(db, `payout_paid:${input.payoutId}`)) return skipped("already_paid");
  const { results } = await db
    .prepare(`SELECT account_id, party_uid, order_id, amount_sen FROM ledger_entries WHERE txn_id = ?`)
    .bind(requested.id)
    .all<{ account_id: number; party_uid: string | null; order_id: string | null; amount_sen: number }>();
  const result = await postTxn(
    db,
    {
      kind: "payout_failed",
      sourceKey,
      externalRef: input.payoutId,
      reverses: requested.id,
      memo: input.reason ? String(input.reason).slice(0, 300) : null,
      occurredAt: input.at,
    },
    results.map((e) => ({ account: e.account_id, party: e.party_uid, orderId: e.order_id, sen: -e.amount_sen })),
    now,
    newId,
  );
  return { result };
};

export const refundPaid = async (
  db: D1Like,
  input: { refundId: string; firestoreOrderId: string; amountSen: number; feeKeptSen: number; at: number },
  now: number,
  newId?: () => string,
): Promise<BookOutcome> => {
  const o = await ledgerOrder(db, input.firestoreOrderId);
  if (!o) return skipped("not_in_ledger");
  const sourceKey = `refund_paid:${input.refundId}`;
  if (await txnBySource(db, sourceKey)) return { result: "exists" };
  if (await txnBySource(db, `order_released:${o.id}`)) return skipped("already_released_to_seller");
  const total = input.amountSen + input.feeKeptSen;
  if (input.amountSen < 0 || input.feeKeptSen < 0 || total <= 0) return skipped("bad_amounts");
  const held = await heldForOrder(db, o.id);
  if (total > held) return skipped(`refund_exceeds_held:${held}`);
  const A = BOOK_ACCOUNTS;
  const result = await postTxn(
    db,
    { kind: "refund_paid", sourceKey, orderId: o.id, externalRef: input.refundId, occurredAt: input.at },
    [
      { account: A.buyerProtectionHeld, party: o.seller_uid, orderId: o.id, sen: total },
      { account: A.billplzReceivable, sen: -input.amountSen },
      { account: A.cancellationFee, orderId: o.id, sen: -input.feeKeptSen },
    ],
    now,
    newId,
  );
  if (input.amountSen > 0) await billplzFee(db, `refund:${input.refundId}`, input.at, now, newId);
  return { result };
};

/** Billplz's RM 1.25, taken from its prepaid credit. */
export const billplzFee = (db: D1Like, ref: string, at: number, now: number, newId?: () => string) =>
  postTxn(
    db,
    { kind: "billplz_fee", sourceKey: `billplz_fee:${ref}`, externalRef: ref, occurredAt: at },
    [
      { account: BOOK_ACCOUNTS.gatewayFees, sen: BILLPLZ_FEE_SEN },
      { account: BOOK_ACCOUNTS.billplzCredit, sen: -BILLPLZ_FEE_SEN },
    ],
    now,
    newId,
  );

/** One Billplz fee per paid collection (bill) not yet charged. Returns how many were posted. */
export const postCollectionFees = async (db: D1Like, now: number, newId?: () => string, limit = 200) => {
  const { results } = await db
    .prepare(
      `SELECT p.provider_bill_id AS billId, p.paid_at AS paidAt FROM payments p
        WHERE p.status IN ('paid', 'duplicate') AND p.provider_bill_id IS NOT NULL AND p.paid_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM ledger_transactions t WHERE t.source_key = 'billplz_fee:bill:' || p.provider_bill_id)
        ORDER BY p.paid_at LIMIT ?`,
    )
    .bind(limit)
    .all<{ billId: string; paidAt: number }>();
  let posted = 0;
  for (const r of results) {
    if ((await billplzFee(db, `bill:${r.billId}`, Number(r.paidAt), now, newId)) === "posted") posted++;
  }
  return posted;
};

/** Number every paid payment that has no receipt yet, oldest first, in one statement. */
export const issueReceipts = async (db: D1Like, now: number): Promise<number> => {
  const before = await db.prepare(`SELECT COUNT(*) AS n FROM receipts`).first<{ n: number }>();
  await db.batch([
    db
      .prepare(
        `INSERT INTO receipts (payment_id, order_id, amount_sen, paid_at, issued_at)
         SELECT p.id, p.order_id, p.amount_sen, p.paid_at, ? FROM payments p
          WHERE p.status = 'paid' AND p.paid_at IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM receipts r WHERE r.payment_id = p.id)
          ORDER BY p.paid_at, p.id`,
      )
      .bind(now),
  ]);
  const after = await db.prepare(`SELECT COUNT(*) AS n FROM receipts`).first<{ n: number }>();
  return Number(after?.n ?? 0) - Number(before?.n ?? 0);
};

// ── Do the books balance? ────────────────────────────────────────────

export interface BooksProblem {
  code: string;
  message: string;
  detail?: unknown;
}

export interface BooksCheck {
  ok: boolean;
  totalSen: number;
  transactions: number;
  problems: BooksProblem[];
  trialBalance: { code: string; kind: string; balanceSen: number }[];
}

/**
 * The nightly check (scripts/ledger-backup.mjs runs the same SQL). Every
 * problem here means money is mis-recorded, not just late.
 */
export const checkBooks = async (db: D1Like): Promise<BooksCheck> => {
  const problems: BooksProblem[] = [];
  const total = await db.prepare(`SELECT COALESCE(SUM(amount_sen), 0) AS s FROM ledger_entries`).first<{ s: number }>();
  const totalSen = Number(total?.s ?? 0);
  if (totalSen !== 0) problems.push({ code: "books_unbalanced", message: `All entries add up to ${totalSen} sen, not 0.` });

  const unbalanced = await db
    .prepare(
      `SELECT txn_id AS txnId, SUM(amount_sen) AS s FROM ledger_entries GROUP BY txn_id HAVING SUM(amount_sen) <> 0 LIMIT 50`,
    )
    .all<{ txnId: string; s: number }>();
  if (unbalanced.results.length) {
    problems.push({ code: "transaction_unbalanced", message: `${unbalanced.results.length} transaction(s) don't balance.`, detail: unbalanced.results });
  }

  const empty = await db
    .prepare(
      `SELECT t.id, t.source_key AS sourceKey FROM ledger_transactions t
        WHERE NOT EXISTS (SELECT 1 FROM ledger_entries e WHERE e.txn_id = t.id) LIMIT 50`,
    )
    .all<{ id: string; sourceKey: string }>();
  if (empty.results.length) {
    problems.push({ code: "transaction_empty", message: `${empty.results.length} transaction(s) have no entries.`, detail: empty.results });
  }

  // A liability with a debit balance means more left than was owed: a
  // seller paid twice, or a refund bigger than the payment.
  const overdrawn = await db
    .prepare(
      `SELECT a.code, e.party_uid AS party, SUM(e.amount_sen) AS s
         FROM ledger_entries e JOIN ledger_accounts a ON a.id = e.account_id
        WHERE a.kind = 'liability'
        GROUP BY a.code, e.party_uid HAVING SUM(e.amount_sen) > 0 LIMIT 50`,
    )
    .all<{ code: string; party: string | null; s: number }>();
  if (overdrawn.results.length) {
    problems.push({ code: "liability_overdrawn", message: `${overdrawn.results.length} balance(s) owed went below zero.`, detail: overdrawn.results });
  }

  const orderOverdrawn = await db
    .prepare(
      `SELECT order_id AS orderId, SUM(amount_sen) AS s FROM ledger_entries WHERE account_id = ?
        GROUP BY order_id HAVING SUM(amount_sen) > 0 LIMIT 50`,
    )
    .bind(BOOK_ACCOUNTS.buyerProtectionHeld)
    .all<{ orderId: string; s: number }>();
  if (orderOverdrawn.results.length) {
    problems.push({ code: "order_overdrawn", message: `${orderOverdrawn.results.length} order(s) released or refunded more than was paid.`, detail: orderOverdrawn.results });
  }

  const uncaptured = await db
    .prepare(
      `SELECT p.provider_bill_id AS billId FROM payments p
        WHERE p.status IN ('paid', 'duplicate')
          AND NOT EXISTS (SELECT 1 FROM ledger_transactions t WHERE t.source_key = 'payment_captured:' || p.provider_bill_id)
        LIMIT 50`,
    )
    .all<{ billId: string }>();
  if (uncaptured.results.length) {
    problems.push({ code: "payment_not_posted", message: `${uncaptured.results.length} paid bill(s) have no ledger posting.`, detail: uncaptured.results });
  }

  const count = await db.prepare(`SELECT COUNT(*) AS n FROM ledger_transactions`).first<{ n: number }>();
  const tb = await db
    .prepare(
      `SELECT a.code, a.kind, COALESCE(SUM(e.amount_sen), 0) AS balanceSen
         FROM ledger_accounts a LEFT JOIN ledger_entries e ON e.account_id = a.id
        GROUP BY a.id ORDER BY a.id`,
    )
    .all<{ code: string; kind: string; balanceSen: number }>();
  return {
    ok: problems.length === 0,
    totalSen,
    transactions: Number(count?.n ?? 0),
    problems,
    trialBalance: tb.results.map((r) => ({ ...r, balanceSen: Number(r.balanceSen) })),
  };
};

// ── Reports ──────────────────────────────────────────────────────────

export interface AccountMovement {
  code: string;
  kind: string;
  openingSen: number;
  debitSen: number;
  creditSen: number;
  closingSen: number;
}

/** Each account's opening balance, debits, credits and closing balance for [fromMs, toMs). */
export const accountSummary = async (db: D1Like, fromMs: number, toMs: number) => {
  const { results } = await db
    .prepare(
      `SELECT a.code, a.kind,
              COALESCE(SUM(CASE WHEN t.occurred_at < ? THEN e.amount_sen END), 0) AS openingSen,
              COALESCE(SUM(CASE WHEN t.occurred_at >= ? AND t.occurred_at < ? AND e.amount_sen > 0 THEN e.amount_sen END), 0) AS debitSen,
              COALESCE(SUM(CASE WHEN t.occurred_at >= ? AND t.occurred_at < ? AND e.amount_sen < 0 THEN -e.amount_sen END), 0) AS creditSen,
              COALESCE(SUM(CASE WHEN t.occurred_at < ? THEN e.amount_sen END), 0) AS closingSen
         FROM ledger_accounts a
         LEFT JOIN ledger_entries e ON e.account_id = a.id
         LEFT JOIN ledger_transactions t ON t.id = e.txn_id
        GROUP BY a.id ORDER BY a.id`,
    )
    .bind(fromMs, fromMs, toMs, fromMs, toMs, toMs)
    .all<AccountMovement>();
  const accounts = results.map((r) => ({
    ...r,
    openingSen: Number(r.openingSen),
    debitSen: Number(r.debitSen),
    creditSen: Number(r.creditSen),
    closingSen: Number(r.closingSen),
  }));
  const net = (kind: string) =>
    accounts.filter((a) => a.kind === kind).reduce((t, a) => t + a.creditSen - a.debitSen, 0);
  const revenueSen = net("revenue");
  const expenseSen = -net("expense");
  const { results: kinds } = await db
    .prepare(
      `SELECT kind, COUNT(*) AS n FROM ledger_transactions WHERE occurred_at >= ? AND occurred_at < ? GROUP BY kind ORDER BY kind`,
    )
    .bind(fromMs, toMs)
    .all<{ kind: string; n: number }>();
  return { accounts, revenueSen, expenseSen, profitSen: revenueSen - expenseSen, transactions: kinds };
};

export interface JournalRow {
  occurredAt: number;
  kind: string;
  sourceKey: string;
  externalRef: string | null;
  memo: string | null;
  account: string;
  party: string | null;
  firestoreOrderId: string | null;
  amountSen: number;
  receipt: number | null;
}

/** Every entry in [fromMs, toMs), oldest first. */
export const journal = async (db: D1Like, fromMs: number, toMs: number, limit = 20000) => {
  const { results } = await db
    .prepare(
      `SELECT t.occurred_at AS occurredAt, t.kind, t.source_key AS sourceKey, t.external_ref AS externalRef, t.memo,
              a.code AS account, e.party_uid AS party, o.legacy_firestore_id AS firestoreOrderId,
              e.amount_sen AS amountSen, r.number AS receipt
         FROM ledger_entries e
         JOIN ledger_transactions t ON t.id = e.txn_id
         JOIN ledger_accounts a ON a.id = e.account_id
         LEFT JOIN orders o ON o.id = COALESCE(e.order_id, t.order_id)
         LEFT JOIN payments p ON t.kind = 'payment_captured' AND p.provider_bill_id = substr(t.source_key, 18)
         LEFT JOIN receipts r ON r.payment_id = p.id
        WHERE t.occurred_at >= ? AND t.occurred_at < ?
        ORDER BY t.occurred_at, t.id, e.id LIMIT ?`,
    )
    .bind(fromMs, toMs, limit)
    .all<JournalRow>();
  return results.map((r) => ({ ...r, amountSen: Number(r.amountSen) }));
};

/** One seller's money: held, owed and in transit, with every movement in [fromMs, toMs). */
export const sellerStatement = async (db: D1Like, sellerUid: string, fromMs: number, toMs: number) => {
  const A = BOOK_ACCOUNTS;
  const accounts = [A.buyerProtectionHeld, A.sellerPayable, A.payoutInTransit];
  const balance = async (before: number) => {
    const { results } = await db
      .prepare(
        `SELECT e.account_id AS account, COALESCE(SUM(e.amount_sen), 0) AS s
           FROM ledger_entries e JOIN ledger_transactions t ON t.id = e.txn_id
          WHERE e.party_uid = ? AND e.account_id IN (?, ?, ?) AND t.occurred_at < ?
          GROUP BY e.account_id`,
      )
      .bind(sellerUid, ...accounts, before)
      .all<{ account: number; s: number }>();
    const of = (id: number) => 0 - Number(results.find((r) => r.account === id)?.s ?? 0);
    return { heldSen: of(A.buyerProtectionHeld), payableSen: of(A.sellerPayable), inTransitSen: of(A.payoutInTransit) };
  };
  const { results } = await db
    .prepare(
      `SELECT t.occurred_at AS occurredAt, t.kind, t.external_ref AS externalRef, a.code AS account,
              o.legacy_firestore_id AS firestoreOrderId, -e.amount_sen AS owedChangeSen
         FROM ledger_entries e
         JOIN ledger_transactions t ON t.id = e.txn_id
         JOIN ledger_accounts a ON a.id = e.account_id
         LEFT JOIN orders o ON o.id = COALESCE(e.order_id, t.order_id)
        WHERE e.party_uid = ? AND e.account_id IN (?, ?, ?) AND t.occurred_at >= ? AND t.occurred_at < ?
        ORDER BY t.occurred_at, t.id, e.id LIMIT 5000`,
    )
    .bind(sellerUid, ...accounts, fromMs, toMs)
    .all<{ occurredAt: number; kind: string; externalRef: string | null; account: string; firestoreOrderId: string | null; owedChangeSen: number }>();
  return {
    sellerUid,
    opening: await balance(fromMs),
    closing: await balance(toMs),
    lines: results.map((r) => ({ ...r, owedChangeSen: Number(r.owedChangeSen) })),
  };
};

// ── Billplz statement check ──────────────────────────────────────────

export interface StatementRow {
  billId: string;
  amountSen: number;
  paid: boolean | null;
}

const splitCsvLine = (line: string): string[] => {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { out.push(cur); cur = ""; }
    else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
};

/**
 * Read a Billplz export (CSV). Finds the bill id, amount and paid/state
 * columns by their headers, so a reordered export still reads. Amounts are
 * ringgit ("58.00") unless the header says sen.
 */
export const parseStatementCsv = (text: string): { rows: StatementRow[]; error?: string } => {
  const lines = String(text || "").replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { rows: [], error: "The file has no rows." };
  const head = splitCsvLine(lines[0]!).map((h) => h.toLowerCase());
  const idCol = head.findIndex((h) => /^(bill[ _]?)?id$/.test(h) || h === "bill id" || h === "bill_id");
  const amountCol = head.findIndex((h) => /^(paid[ _])?amount/.test(h) || h === "amount");
  const paidCol = head.findIndex((h) => h === "paid" || h === "state" || h === "status");
  if (idCol < 0 || amountCol < 0) {
    return { rows: [], error: "Couldn't find the bill id and amount columns. The first row should name them (for example ID, Amount, State)." };
  }
  const inSen = /sen|cents/.test(head[amountCol]!);
  const rows: StatementRow[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    const billId = cells[idCol] ?? "";
    if (!billId) continue;
    const raw = String(cells[amountCol] ?? "").replace(/[^0-9.\-]/g, "");
    const amountSen = inSen ? Math.round(Number(raw)) : rmToSen(raw);
    const p = paidCol >= 0 ? String(cells[paidCol] ?? "").toLowerCase() : "";
    const paid = paidCol < 0 ? null : p === "true" || p === "paid" || p === "1" || p === "yes";
    rows.push({ billId, amountSen, paid });
  }
  return { rows };
};

/** Compare a Billplz statement with the payments the ledger has for [fromMs, toMs). */
export const compareStatement = async (db: D1Like, rows: StatementRow[], fromMs: number, toMs: number) => {
  const paidRows = rows.filter((r) => r.paid !== false);
  const { results } = await db
    .prepare(
      `SELECT p.provider_bill_id AS billId, p.amount_sen AS amountSen, p.status, p.paid_at AS paidAt,
              o.legacy_firestore_id AS firestoreOrderId
         FROM payments p JOIN orders o ON o.id = p.order_id
        WHERE p.status IN ('paid', 'duplicate') AND p.paid_at >= ? AND p.paid_at < ?
        LIMIT 20000`,
    )
    .bind(fromMs, toMs)
    .all<{ billId: string; amountSen: number; status: string; paidAt: number; firestoreOrderId: string }>();
  const ledger = new Map(results.map((r) => [r.billId, r]));
  const statement = new Map(paidRows.map((r) => [r.billId, r]));

  // Bills paid outside the dates asked for still count as in the ledger.
  const { results: everPaid } = await db
    .prepare(`SELECT provider_bill_id AS billId, status FROM payments WHERE provider_bill_id IS NOT NULL LIMIT 200000`)
    .all<{ billId: string; status: string }>();
  const statusOf = new Map(everPaid.map((r) => [r.billId, r.status]));
  const missingInLedger = paidRows
    .filter((r) => !ledger.has(r.billId) && !["paid", "duplicate"].includes(statusOf.get(r.billId) ?? ""))
    .map((r) => ({ billId: r.billId, amountSen: r.amountSen, knownUnpaid: statusOf.has(r.billId) }));
  const missingInStatement = results
    .filter((r) => !statement.has(r.billId))
    .map((r) => ({ billId: r.billId, amountSen: Number(r.amountSen), firestoreOrderId: r.firestoreOrderId, paidAt: r.paidAt }));
  const amountMismatch = paidRows
    .filter((r) => ledger.has(r.billId) && Number(ledger.get(r.billId)!.amountSen) !== r.amountSen)
    .map((r) => ({ billId: r.billId, statementSen: r.amountSen, ledgerSen: Number(ledger.get(r.billId)!.amountSen) }));
  const statementSen = paidRows.reduce((t, r) => t + r.amountSen, 0);
  const ledgerSen = results.reduce((t, r) => t + Number(r.amountSen), 0);
  return {
    agrees: !missingInLedger.length && !missingInStatement.length && !amountMismatch.length,
    statementRows: paidRows.length,
    ledgerPayments: results.length,
    statementSen,
    ledgerSen,
    missingInLedger,
    missingInStatement,
    amountMismatch,
  };
};

// ── CSV ──────────────────────────────────────────────────────────────

const csvCell = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "number") return String(v);
  let s = String(v);
  // A spreadsheet runs a cell that starts with = + - @ as a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export const toCsv = (headers: string[], rows: unknown[][]): string =>
  [headers, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

export const senToRm = (sen: number) => Math.round(sen) / 100;
