// The ledger for the books endpoints: 503 when it isn't configured, and a
// clear message when migration 0002 (the books) hasn't been applied yet.

import { ledgerDb } from "~/server/utils/ledger";
import type { D1Like } from "~/server/ledger/db";

export const requireLedger = (): D1Like => {
  const db = ledgerDb();
  if (!db) throw createError({ statusCode: 503, message: "The ledger database isn't configured on this site" });
  return db;
};

export const booksError = (e: any): never => {
  const msg = String(e?.message ?? e);
  if (/no such table: receipts|no such column: external_ref/.test(msg)) {
    throw createError({
      statusCode: 503,
      message: "The ledger hasn't been updated for the books yet. Run the \"Ledger database\" workflow on GitHub.",
    });
  }
  throw e;
};
