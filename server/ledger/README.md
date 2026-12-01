# Order and payout ledger (Turso)

Design: https://claude.ai/artifact/4Yk63zjf7reDKwEK2kMAdV. The database is Turso Free (libSQL, which is
SQLite), reached straight from Netlify functions with `@libsql/client/web`.

**Stage 1 (this code): shadow only.** The Billplz callback (`server/api/billplz/webhook.post.ts`) checks
Billplz's signature, settles the order in Firestore as before, then records the same payment here
(`server/utils/ledger.ts` → `shadow.ts`). Mint Condition staff compare the two at
`/api/mc/ledger/reconcile?days=7`. Nothing buyers see depends on the ledger yet, and a ledger failure only
logs `ledger.shadow_failed`.

- Every payment is one batch (one transaction) that ends by checking the posting balances.
- The ledger is append-only, order amounts are frozen once paid, and status moves are checked by
  triggers (`migrations/0001_init.sql`).
- A second paid bill on one order is booked as a refund owed; a card sold to two orders is logged as
  `ledger.double_sell_detected`.

**Stage 2: server-priced checkout, cards held before payment.**

- Orders are placed by `/api/orders/place` (the browser sends card ids only) and priced on the server
  (`server/utils/order-pricing.ts`): card prices from the listings, a winning bid from the auction, postage
  from a server quote to the order's delivery address. `firestore.rules` no longer let a browser create an
  order or write its money fields, so the RM 0.01 total is gone.
- `create-bill` then calls `holdOrder` (`checkout.ts`): one batch writes the order as `awaiting_payment` and
  claims every card in `listing_locks` as `held` for 30 minutes, asserting each claim. A card another live
  order holds, or one already sold, aborts the batch and no bill is made (409). A lapsed hold can be taken
  by the next buyer; its open bill is voided and deleted at Billplz.
- The bill is recorded as a `created` payment. The Billplz callback (`shadow.ts`) turns the order `paid`
  and the holds `sold`, at the fees Firestore settled with.
- With the ledger configured, a ledger outage stops checkout (503, `ledger.hold_failed`) rather than
  making a bill without a hold. Unconfigured, holds are skipped and checkout works as before.
- Holds are not released when an unpaid order is cancelled in the browser; they lapse after 30 minutes.

**The books (migration 0002, `books.ts`): internal accounting on top of stages 1 and 2.**

- After the payment, `server/utils/ledger-books.ts` reads what Firestore decided and posts it, each
  posting idempotent through `source_key`:
  - `order_released`: delivered + 3-day hold, no open problem or refund. The held amount splits into the
    seller's payable (Firestore `sellerPayout`), commission, SST, the RM 1.25 consolidation fee (up to the
    order's join fee) and postage TCGo kept for a label it bought. An order whose figures add up to more
    than was paid is left out and listed, never forced.
  - `payout_requested` (payable to in transit, less the withdrawal fee), `payout_paid` (from money at
    Billplz, or the holding bank for a manual transfer), `payout_failed` (a reversing transaction).
    A payout is booked only once all its orders are released.
  - `refund_paid` (out of Buyer Protection, any fee kept is cancellation-fee revenue).
  - `billplz_fee`: RM 1.25 per paid bill and per Payment Order, charged to `asset:billplz_credit`.
    Top-ups to that credit aren't posted yet, so it runs negative.
  - Receipt numbers (`TCGO-R-000001`…) for every paid payment, in payment order. Never reused or changed.
- Runs from Mint Condition > Books ("Update the books") or the nightly backup workflow
  (`POST /api/mc/ledger/sync`, staff `finance.view` or `x-cron-key` = `NUXT_CRON_SECRET`). It stops
  after 8 s and the next run carries on.
- Reports (`/api/mc/ledger/report`, JSON or `&format=csv`): `summary` (each account's opening, debit,
  credit, closing and the period's profit), `journal` (every entry, with receipt numbers), `seller`
  (one seller's held, owed and in-transit money) and `receipts`. Periods are Malaysia dates.
- `/api/mc/ledger/health`: do the books balance (sum of all entries, each transaction, no liability
  below zero, no order released or refunded beyond what was paid, every paid bill posted).
- `/api/mc/ledger/statement`: compares an uploaded Billplz CSV export with the ledger's payments.
- Orders paid before the ledger started aren't in it and are skipped quietly.

## Backup and retention

`.github/workflows/ledger-backup.yml`, every night at 03:00 Malaysia time: dumps the whole database to
SQL (`scripts/ledger-backup.mjs`), gzips and encrypts it (AES-256, secret `LEDGER_BACKUP_PASSPHRASE`),
keeps it as an artifact for 90 days and, on the 1st of each month (and on every manual run), as an asset
of the release `ledger-backups-YYYY`, which GitHub keeps until deleted: the 7-year record. Then it runs the
books check and fails (GitHub emails the owner) if they don't balance. If the repository variable
`SITE_URL` and secret `CRON_SECRET` are set, it first updates the books from Firestore.

Restore into an empty database: `scripts/ledger-restore.mjs` (steps at its top). Dry run restores into a
local file; Turso only behind `--to-turso --yes`, and only into an empty database.

## Setup

1. Turso: create a database (closest location to Netlify's functions, which run in US East / Ohio by
   default). Copy its URL (`libsql://…turso.io`) and create a database token.
2. GitHub, environment `ledger-production`: `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN`.
   `.github/workflows/ledger-database.yml` applies migrations on pushes to `staging` or `main`; on a pull
   request it only checks the connection.
3. Netlify: `NUXT_LEDGER_DATABASE_URL` and `NUXT_LEDGER_DATABASE_TOKEN` (same two values). Unset = off.
4. Backup: in environment `ledger-production` add `LEDGER_BACKUP_PASSPHRASE` (a long random passphrase,
   kept somewhere safe outside GitHub too: without it no backup can be read). Optional: repository
   variable `SITE_URL` (e.g. `https://tcgo.shop`) and secret `CRON_SECRET` (same as Netlify's
   `NUXT_CRON_SECRET`) so the nightly run also updates the books.

Billplz is in sandbox for now. When it goes live, clear the sandbox rows first.

## Local

    TURSO_DATABASE_URL=file:/tmp/ledger.db node scripts/ledger-migrate.mjs

`npm test` runs `test/ledger.test.ts` on libSQL and on node:sqlite.
