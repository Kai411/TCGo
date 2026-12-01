// Bring the books up to date with Firestore (server/utils/ledger-books.ts).
// Idempotent. Triggered by staff ("Update the books" on Mint Condition >
// Books) or by the nightly ledger backup workflow presenting x-cron-key
// matching NUXT_CRON_SECRET. With no secret configured the scheduled path is
// refused.

import { getAdminFirestore } from "~/server/utils/firebase-admin";
import { requireStaff } from "~/server/utils/staff-auth";
import { noteAction, noteError } from "~/server/utils/oplog";
import { requireLedger, booksError } from "~/server/utils/ledger-books-db";
import { syncBooks } from "~/server/utils/ledger-books";

const timingSafeEqual = (a: string, b: string) => {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
};

export default defineEventHandler(async (event) => {
  const cronKey = getHeader(event, "x-cron-key") || "";
  const cronSecret = String(useRuntimeConfig().cronSecret || "");
  let actor: { staffId: string; name: string } | Awaited<ReturnType<typeof requireStaff>>;
  if (cronKey) {
    if (!cronSecret || !timingSafeEqual(cronKey, cronSecret)) {
      throw createError({ statusCode: 401, message: "Invalid scheduler key" });
    }
    actor = { staffId: "scheduler", name: "Scheduled run" };
  } else {
    actor = await requireStaff(event, "finance.view");
  }

  const days = Math.min(400, Math.max(1, Math.floor(Number(getQuery(event).days) || 60)));
  const db = requireLedger();
  const report = await syncBooks(getAdminFirestore(), db, { days }).catch(booksError);

  const posted = Object.values(report.posted).reduce((t, n) => t + n, 0);
  if (report.skipped.length) {
    noteError({
      area: "payment",
      severity: "warning",
      code: "ledger.books_skipped",
      message: `The books sync left ${report.skipped.length} item(s) out.`,
      context: { skipped: report.skipped.slice(0, 20) },
      hint: "Each one is an order, payout or refund whose amounts don't fit what the ledger holds. Open Mint Condition > Books to see them.",
    });
  }
  if (posted || report.receiptsIssued) {
    noteAction({
      area: "payout",
      action: "ledger.books_synced",
      actor,
      subject: "ledger",
      summary: `Books updated: ${posted} posting(s), ${report.receiptsIssued} receipt(s).`,
    });
  }
  return report;
});
