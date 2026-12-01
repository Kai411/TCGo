// Report periods for the books, in Malaysia time (UTC+8, no daylight saving).
// `from` and `to` are calendar dates (YYYY-MM-DD); `to` is included.

const MYT_MS = 8 * 3600e3;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const startOf = (date: string) => Date.parse(`${date}T00:00:00Z`) - MYT_MS;

/** Today's date in Malaysia, as YYYY-MM-DD. */
export const mytDate = (ms: number) => new Date(ms + MYT_MS).toISOString().slice(0, 10);

/** A period from query strings; defaults to this month so far. */
export const periodFrom = (q: { from?: unknown; to?: unknown }, now = Date.now()) => {
  const today = mytDate(now);
  const from = typeof q.from === "string" && DATE.test(q.from) ? q.from : `${today.slice(0, 8)}01`;
  const to = typeof q.to === "string" && DATE.test(q.to) ? q.to : today;
  const fromMs = startOf(from);
  const toMs = startOf(to) + 864e5;
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs) || toMs <= fromMs) {
    throw createError({ statusCode: 400, message: "The period's end must be on or after its start." });
  }
  if (toMs - fromMs > 400 * 864e5) {
    throw createError({ statusCode: 400, message: "Pick a period of at most 400 days." });
  }
  return { from, to, fromMs, toMs };
};

/** A timestamp as Malaysia date and time, for CSV files. */
export const mytDateTime = (ms: number) => new Date(ms + MYT_MS).toISOString().slice(0, 19).replace("T", " ");
