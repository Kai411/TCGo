// Per-IP rate limit for the Dex proxy (/api/dex/*).
//
// It does nothing but carry Netlify's code-based rate-limit rule: Netlify
// counts requests per IP at its edge, before our server function runs, and
// answers 429 once an IP passes the limit. The Free plan allows two such
// rules per site; the other is rate-limit-open-api.ts.
//
// 120 a minute is well above a person browsing (a Dex page or card page makes
// 2 to 6 calls) and, with the page and id-list caps in shared/dex-proxy.ts,
// keeps one IP to roughly 6,000 cards a minute. Phone networks put many
// people behind one IP, so raise this before launch traffic if 429s show up.
export default async () => undefined;

export const config = {
  path: "/api/dex/*",
  rateLimit: {
    windowLimit: 120,
    windowSize: 60,
    aggregateBy: ["ip", "domain"],
  },
};
