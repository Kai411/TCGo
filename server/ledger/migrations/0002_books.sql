-- TCGo ledger, migration 0002: the books (internal accounting).
-- Adds what server/ledger/books.ts needs to post the money after a payment
-- (order released to the seller, payouts, refunds, Billplz fees), number
-- receipts, and report. Nothing here changes or removes a stage 1 or 2 row.

-- Two accounts the chart was missing.
--   asset:billplz_credit       Billplz's prepaid credit balance. Its RM 1.25 per
--                              collection and per Payment Order comes off it, not
--                              off the transfer (shared/finance.ts). Top-ups are
--                              not posted yet, so it runs negative: that is the
--                              total Billplz has charged.
--   revenue:consolidation_fee  The RM 1.25 join fee on a combined parcel
--                              (shared/order-joining.ts JOIN_FEE_MYR).
INSERT INTO ledger_accounts (id, code, kind, per_party) VALUES
  (16, 'asset:billplz_credit',       'asset',   0),
  (17, 'revenue:consolidation_fee',  'revenue', 0);

-- The Firestore document a posting came from (payout batch id, refund id), so
-- a report line can be traced back. ledger_transactions stays append-only:
-- adding a column changes no existing row's values.
ALTER TABLE ledger_transactions ADD COLUMN external_ref TEXT;
CREATE INDEX ledger_transactions_occurred ON ledger_transactions (occurred_at);
CREATE INDEX ledger_transactions_order ON ledger_transactions (order_id);
CREATE INDEX ledger_entries_txn ON ledger_entries (txn_id);

-- Receipt numbers: one per paid payment, in the order payments were paid.
-- INTEGER PRIMARY KEY AUTOINCREMENT never reuses a number, even after a
-- rollback, and receipts can't be changed or removed.
CREATE TABLE receipts (
  number     INTEGER PRIMARY KEY AUTOINCREMENT,
  payment_id TEXT NOT NULL UNIQUE REFERENCES payments(id),
  order_id   TEXT NOT NULL REFERENCES orders(id),
  amount_sen INTEGER NOT NULL CHECK (amount_sen > 0),
  paid_at    INTEGER NOT NULL,
  issued_at  INTEGER NOT NULL
);
CREATE TRIGGER receipts_no_update BEFORE UPDATE ON receipts
  BEGIN SELECT RAISE(ABORT, 'ledger_append_only'); END;
CREATE TRIGGER receipts_no_delete BEFORE DELETE ON receipts
  BEGIN SELECT RAISE(ABORT, 'ledger_append_only'); END;
