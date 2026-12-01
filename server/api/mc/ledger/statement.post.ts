// Billplz statement check: staff upload Billplz's CSV export of paid bills for
// a period and get back bills Billplz has that the ledger doesn't, payments
// the ledger has that Billplz doesn't, and amounts that differ.
// Body: { csv: "<file text>", from: "YYYY-MM-DD", to: "YYYY-MM-DD" }. Nothing is written.

import { requireStaff } from "~/server/utils/staff-auth";
import { requireLedger } from "~/server/utils/ledger-books-db";
import { periodFrom } from "~/server/utils/ledger-period";
import { parseStatementCsv, compareStatement } from "~/server/ledger/books";

export default defineEventHandler(async (event) => {
  await requireStaff(event, "finance.view");
  const body = (await readBody(event)) as { csv?: unknown; from?: unknown; to?: unknown };
  const text = typeof body?.csv === "string" ? body.csv : "";
  if (!text) throw createError({ statusCode: 400, message: "Attach the Billplz CSV file." });
  if (text.length > 5_000_000) throw createError({ statusCode: 413, message: "The file is too big (5 MB at most)." });
  const p = periodFrom(body ?? {});
  const parsed = parseStatementCsv(text);
  if (parsed.error) throw createError({ statusCode: 400, message: parsed.error });
  return { period: p, ...(await compareStatement(requireLedger(), parsed.rows, p.fromMs, p.toMs)) };
});
