// Load a ledger backup (made by scripts/ledger-backup.mjs) into an EMPTY database.
//
// 1. Decrypt and unzip the backup (the passphrase is the GitHub secret
//    LEDGER_BACKUP_PASSPHRASE; you have it, nobody else does):
//      openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in ledger-YYYY-MM-DD.sql.gz.enc | gunzip > ledger.sql
// 2. Dry run (default): restores into a local file and prints what is there.
//      node --experimental-strip-types scripts/ledger-restore.mjs ledger.sql
//    → writes ledger-restored.db next to you. Nothing remote is touched.
// 3. Into a new, empty Turso database (only behind --yes):
//      TURSO_DATABASE_URL=libsql://<new-db>... TURSO_AUTH_TOKEN=... \
//        node --experimental-strip-types scripts/ledger-restore.mjs ledger.sql --to-turso --yes
//    Refuses if that database already has tables. Never restore over the live ledger.

import { createClient } from "@libsql/client";
import { readFileSync, existsSync } from "node:fs";
import { fromLibsql } from "../server/ledger/db.ts";
import { checkBooks } from "../server/ledger/books.ts";

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
if (!file || !existsSync(file)) {
  console.error("Usage: node --experimental-strip-types scripts/ledger-restore.mjs <ledger.sql> [--to-turso --yes]");
  process.exit(1);
}
const toTurso = args.includes("--to-turso");
if (toTurso && !args.includes("--yes")) {
  console.error("Restoring into Turso needs --yes. Run without --to-turso first to check the backup locally.");
  process.exit(1);
}
const target = toTurso ? process.env.TURSO_DATABASE_URL : "file:ledger-restored.db";
if (!target) {
  console.error("TURSO_DATABASE_URL is not set");
  process.exit(1);
}
if (!toTurso && existsSync("ledger-restored.db")) {
  console.error("ledger-restored.db already exists here. Move or delete it first.");
  process.exit(1);
}
const client = createClient({ url: target, authToken: toTurso ? process.env.TURSO_AUTH_TOKEN : undefined });
const existing = await client.execute("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'");
if (Number(existing.rows[0].n) > 0) {
  console.error("That database isn't empty. Restore only into a new, empty database.");
  process.exit(1);
}
await client.executeMultiple(readFileSync(file, "utf8"));
const books = await checkBooks(fromLibsql(client));
const orders = await client.execute("SELECT COUNT(*) AS n FROM orders");
console.log(`Restored into ${toTurso ? "Turso" : "ledger-restored.db"}: ${orders.rows[0].n} orders, ${books.transactions} ledger transactions.`);
console.log(books.ok ? "The books balance." : `Problems: ${books.problems.map((p) => p.code).join(", ")}`);
client.close();
