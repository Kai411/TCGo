// Do the books balance? The same check the nightly backup runs.
// Open it signed in to Mint Condition: /api/mc/ledger/health

import { requireStaff } from "~/server/utils/staff-auth";
import { requireLedger } from "~/server/utils/ledger-books-db";
import { checkBooks } from "~/server/ledger/books";

export default defineEventHandler(async (event) => {
  await requireStaff(event, "finance.view");
  return checkBooks(requireLedger());
});
