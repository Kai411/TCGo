// Nightly ledger backup and books check (.github/workflows/ledger-backup.yml).
//
//   node --experimental-strip-types scripts/ledger-backup.mjs --out ledger.sql   # dump + check
//   node --experimental-strip-types scripts/ledger-backup.mjs --check            # check only
//
// Reads TURSO_DATABASE_URL and TURSO_AUTH_TOKEN (a file: URL works for a local
// copy). Read-only: it never writes to the database.
//
// The dump is plain SQL that rebuilds the whole database: tables first, then
// every row (generated columns left out, SQLite recomputes them), then
// indexes, views and triggers, so restoring doesn't trip the ledger's own
// rules. scripts/ledger-restore.mjs loads it.
//
// Exit code 2 when the books don't balance (server/ledger/books.ts
// checkBooks), so the workflow fails and GitHub emails the repository owner.

import { createClient } from "@libsql/client";
import { writeFileSync } from "node:fs";
import { fromLibsql } from "../server/ledger/db.ts";
import { checkBooks } from "../server/ledger/books.ts";

const args = process.argv.slice(2);
const checkOnly = args.includes("--check");
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args[outAt + 1] : null;
if (!checkOnly && !out) {
  console.error("Give --out <file> or --check");
  process.exit(1);
}
const url = process.env.TURSO_DATABASE_URL;
if (!url) {
  console.error("TURSO_DATABASE_URL is not set");
  process.exit(1);
}
const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });

const q = (v) => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "bigint" || typeof v === "number") return String(v);
  if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return `X'${Buffer.from(v).toString("hex")}'`;
  return `'${String(v).replace(/'/g, "''")}'`;
};
const ident = (s) => `"${String(s).replace(/"/g, '""')}"`;

if (!checkOnly) {
  const schema = (await client.execute(
    "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
  )).rows;
  const tables = schema.filter((r) => r.type === "table");
  const lines = [
    `-- TCGo ledger backup, ${new Date().toISOString()}`,
    "-- Restore with scripts/ledger-restore.mjs (into an empty database).",
    "PRAGMA foreign_keys = OFF;",
    "BEGIN;",
  ];
  for (const t of tables) lines.push(`${t.sql};`);
  let rowCount = 0;
  for (const t of tables) {
    const cols = (await client.execute(`PRAGMA table_xinfo(${ident(t.name)})`)).rows
      // hidden 2 and 3 are generated columns: SQLite refuses values for them.
      .filter((c) => Number(c.hidden) === 0)
      .map((c) => String(c.name));
    const list = cols.map(ident).join(", ");
    const res = await client.execute(`SELECT ${list} FROM ${ident(t.name)} ORDER BY rowid`).catch(() =>
      client.execute(`SELECT ${list} FROM ${ident(t.name)}`),
    );
    for (const row of res.rows) {
      lines.push(`INSERT INTO ${ident(t.name)} (${list}) VALUES (${cols.map((_, i) => q(row[i])).join(", ")});`);
      rowCount++;
    }
  }
  for (const kind of ["index", "view", "trigger"]) {
    for (const r of schema.filter((s) => s.type === kind)) lines.push(`${r.sql};`);
  }
  lines.push("COMMIT;");
  writeFileSync(out, lines.join("\n") + "\n");
  console.log(`Dumped ${tables.length} tables, ${rowCount} rows.`);
}

const books = await checkBooks(fromLibsql(client));
console.log(`Books: ${books.transactions} transactions, entries total ${books.totalSen} sen.`);
for (const a of books.trialBalance.filter((r) => r.balanceSen !== 0)) {
  console.log(`  ${a.code.padEnd(34)} ${(a.balanceSen / 100).toFixed(2).padStart(12)}`);
}
client.close();
if (!books.ok) {
  for (const p of books.problems) console.error(`::error::${p.code}: ${p.message} ${p.detail ? JSON.stringify(p.detail).slice(0, 500) : ""}`);
  process.exit(2);
}
console.log("The books balance.");
