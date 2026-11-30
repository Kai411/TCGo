// Per-IP rate limit for the server routes anyone can call without signing in
// that are worth abusing: email codes (sends mail, code guessing), staff
// sign-in, the eBay listings lookup (spends our eBay quota) and the Collectr
// link reader (makes our server fetch a page). Same mechanism as
// rate-limit-dex.ts. Their own per-email and per-account limits still apply.
export default async () => undefined;

export const config = {
  path: ["/api/auth/*", "/api/mc/login", "/api/ebay/*", "/api/fetch-card-meta"],
  rateLimit: {
    windowLimit: 20,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
