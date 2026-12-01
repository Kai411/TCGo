<template>
  <div class="mc-page">
    <div class="mc-page-head">
      <div>
        <p class="mc-eyebrow mb-1">Money</p>
        <h1 class="mc-h1">Books</h1>
        <p class="mc-meta mt-1">The order and payout ledger: whether it balances, reports for the accountant, and the Billplz statement check.</p>
      </div>
      <button type="button" class="mc-btn mc-btn-primary" :disabled="syncing" @click="sync">
        {{ syncing ? "Updating…" : "Update the books" }}
      </button>
    </div>

    <p v-if="error" class="mc-callout mb-6" data-tone="bad" role="alert">{{ error }}</p>

    <!-- Health -->
    <section class="mc-section">
      <div v-if="!health && loadingHealth" class="mc-skel h-[96px]" aria-busy="true" aria-label="Loading" />
      <template v-else-if="health">
        <p class="mc-callout mb-3" :data-tone="health.ok ? 'good' : 'bad'" role="status">
          <template v-if="health.ok">The books balance. {{ health.transactions.toLocaleString("en-MY") }} transactions.</template>
          <template v-else>The books need attention: {{ health.problems.map((p) => p.message).join(" ") }}</template>
        </p>
        <div class="mc-card mc-cells">
          <div v-for="c in headline" :key="c.label">
            <p class="mc-label">{{ c.label }}</p>
            <p class="mc-stat-value mc-num">RM {{ fmt(c.sen) }}</p>
            <p class="mc-small">{{ c.hint }}</p>
          </div>
        </div>
      </template>
    </section>

    <section v-if="syncReport" class="mc-section">
      <div class="mc-card mc-card-pad">
        <p class="mc-h3">Last update</p>
        <p class="mc-small mt-1">
          {{ postedCount }} new posting(s), {{ syncReport.receiptsIssued }} receipt(s), {{ syncReport.collectionFeesPosted }} Billplz collection fee(s).
          <template v-if="syncReport.partial"> Stopped early to stay within the time limit: press again to carry on.</template>
        </p>
        <ul v-if="syncReport.skipped.length" class="mc-small mt-2 grid gap-1">
          <li v-for="s in syncReport.skipped" :key="s.what + s.ref">
            Left out {{ WHAT[s.what] || s.what }} <span class="mc-mono">{{ s.ref }}</span>: {{ REASON(s.reason) }}
          </li>
        </ul>
      </div>
    </section>

    <!-- Period report -->
    <section class="mc-section">
      <div class="mc-section-head">
        <h2 class="mc-h2">Period</h2>
      </div>
      <div class="mc-card mc-card-pad">
        <div class="flex flex-wrap items-end gap-3">
          <label class="mc-field">
            <span>From</span>
            <input v-model="from" type="date" class="mc-input" />
          </label>
          <label class="mc-field">
            <span>To</span>
            <input v-model="to" type="date" class="mc-input" />
          </label>
          <button type="button" class="mc-btn" :disabled="loadingSummary" @click="loadSummary">
            {{ loadingSummary ? "Loading…" : "Show" }}
          </button>
        </div>
        <div class="mt-3 flex flex-wrap gap-2">
          <button v-for="d in DOWNLOADS" :key="d.kind" type="button" class="mc-btn mc-btn-sm" :disabled="!!downloading" @click="download(d.kind)">
            {{ downloading === d.kind ? "Preparing…" : d.label }}
          </button>
        </div>
        <p class="mc-small mt-2">Dates are Malaysia time and include the last day. Each CSV opens in Excel or Google Sheets.</p>
      </div>

      <div v-if="summary" class="mc-card mt-3 overflow-x-auto">
        <table class="w-full text-left mc-small">
          <thead>
            <tr class="mc-ink-3">
              <th class="px-4 py-2 font-medium">Account</th>
              <th class="px-4 py-2 font-medium text-right">Opening</th>
              <th class="px-4 py-2 font-medium text-right">Debit</th>
              <th class="px-4 py-2 font-medium text-right">Credit</th>
              <th class="px-4 py-2 font-medium text-right">Closing</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in summary.accounts" :key="a.code" class="border-t" style="border-color: var(--line)">
              <td class="px-4 py-2">{{ ACCOUNT_LABEL[a.code] || a.code }}</td>
              <td class="px-4 py-2 text-right mc-num">{{ fmt(a.openingSen) }}</td>
              <td class="px-4 py-2 text-right mc-num">{{ fmt(a.debitSen) }}</td>
              <td class="px-4 py-2 text-right mc-num">{{ fmt(a.creditSen) }}</td>
              <td class="px-4 py-2 text-right mc-num">{{ fmt(a.closingSen) }}</td>
            </tr>
          </tbody>
        </table>
        <p class="mc-small px-4 py-3 border-t" style="border-color: var(--line)">
          Revenue <span class="mc-num">RM {{ fmt(summary.revenueSen) }}</span> ·
          costs <span class="mc-num">RM {{ fmt(summary.expenseSen) }}</span> ·
          profit <span class="mc-num">RM {{ fmt(summary.profitSen) }}</span>.
          Balances are debit positive, credit negative.
        </p>
      </div>
    </section>

    <!-- Seller statement -->
    <section class="mc-section">
      <div class="mc-section-head">
        <h2 class="mc-h2">Seller statement</h2>
      </div>
      <div class="mc-card mc-card-pad">
        <div class="flex flex-wrap items-end gap-3">
          <label class="mc-field grow">
            <span>Seller's user id</span>
            <input v-model.trim="sellerUid" type="text" class="mc-input mc-mono" placeholder="Firebase uid" autocomplete="off" />
          </label>
          <button type="button" class="mc-btn" :disabled="!sellerUid || !!downloading" @click="download('seller')">
            {{ downloading === "seller" ? "Preparing…" : "Download CSV" }}
          </button>
        </div>
        <p class="mc-small mt-2">Held under Buyer Protection, owed, and in transit to their bank, for the period above.</p>
      </div>
    </section>

    <!-- Billplz statement -->
    <section class="mc-section">
      <div class="mc-section-head">
        <h2 class="mc-h2">Billplz statement check</h2>
      </div>
      <div class="mc-card mc-card-pad">
        <p class="mc-small">
          Export paid bills for the period above from Billplz as CSV, then choose the file. Nothing is changed: this only compares.
        </p>
        <input type="file" accept=".csv,text/csv" class="mt-3 mc-small" :disabled="checking" @change="checkStatement" />
        <template v-if="statement">
          <p class="mc-callout mt-3" :data-tone="statement.agrees ? 'good' : 'bad'" role="status">
            <template v-if="statement.agrees">
              Billplz and the ledger agree: {{ statement.statementRows }} paid bills, RM {{ fmt(statement.statementSen) }}.
            </template>
            <template v-else>
              They differ. Billplz RM {{ fmt(statement.statementSen) }} over {{ statement.statementRows }} bills,
              ledger RM {{ fmt(statement.ledgerSen) }} over {{ statement.ledgerPayments }}.
            </template>
          </p>
          <ul class="mc-small mt-2 grid gap-1">
            <li v-for="m in statement.missingInLedger" :key="'l' + m.billId">
              Billplz has bill <span class="mc-mono">{{ m.billId }}</span> (RM {{ fmt(m.amountSen) }}) that the ledger doesn't show as paid.
            </li>
            <li v-for="m in statement.missingInStatement" :key="'s' + m.billId">
              The ledger has bill <span class="mc-mono">{{ m.billId }}</span> (RM {{ fmt(m.amountSen) }}, order
              <span class="mc-mono">{{ String(m.firestoreOrderId).slice(0, 8).toUpperCase() }}</span>) that isn't in the file.
            </li>
            <li v-for="m in statement.amountMismatch" :key="'a' + m.billId">
              Bill <span class="mc-mono">{{ m.billId }}</span>: Billplz RM {{ fmt(m.statementSen) }}, ledger RM {{ fmt(m.ledgerSen) }}.
            </li>
          </ul>
        </template>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
definePageMeta({ layout: "admin", middleware: "mintcondition" });
useHead({ title: "Books — TCGo Admin" });

interface Health {
  ok: boolean;
  transactions: number;
  problems: { code: string; message: string }[];
  trialBalance: { code: string; kind: string; balanceSen: number }[];
}
interface Summary {
  accounts: { code: string; openingSen: number; debitSen: number; creditSen: number; closingSen: number }[];
  revenueSen: number;
  expenseSen: number;
  profitSen: number;
}
interface SyncReport {
  partial: boolean;
  posted: Record<string, number>;
  skipped: { what: string; ref: string; reason: string }[];
  receiptsIssued: number;
  collectionFeesPosted: number;
}

const { mcFetch } = useMcFetch();
const error = ref("");
const health = ref<Health | null>(null);
const loadingHealth = ref(false);
const syncing = ref(false);
const syncReport = ref<SyncReport | null>(null);
const summary = ref<Summary | null>(null);
const loadingSummary = ref(false);
const downloading = ref<string | null>(null);
const sellerUid = ref("");
const checking = ref(false);
const statement = ref<any>(null);

const mytToday = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const to = ref(mytToday());
const from = ref(`${mytToday().slice(0, 8)}01`);

const ACCOUNT_LABEL: Record<string, string> = {
  "asset:billplz_receivable": "Money at Billplz",
  "asset:holding_bank": "Holding bank account",
  "asset:operating_bank": "Operating bank account",
  "asset:delyva_credit": "Delyva credit",
  "asset:billplz_credit": "Billplz prepaid credit",
  "liability:buyer_protection_held": "Held under Buyer Protection",
  "liability:seller_payable": "Owed to sellers",
  "liability:payout_in_transit": "Payouts in transit",
  "liability:refund_payable": "Refunds owed",
  "liability:sst_payable": "SST owed",
  "revenue:commission": "Commission",
  "revenue:postage": "Postage kept",
  "revenue:cancellation_fee": "Cancellation fees",
  "revenue:withdrawal_fee": "Withdrawal fees",
  "revenue:consolidation_fee": "Consolidation fees",
  "expense:gateway_fees": "Billplz fees",
  "expense:postage": "Courier labels",
};
const WHAT: Record<string, string> = {
  order_released: "order",
  payout_requested: "payout",
  payout_paid: "payout",
  payout_failed: "payout",
  refund_paid: "refund",
};
const REASON = (r: string) => {
  if (r === "nothing_held") return "nothing is held for it (refunded or never paid through the ledger)";
  if (r === "orders_not_in_ledger") return "some of its orders aren't in the ledger";
  if (r.startsWith("amounts_exceed_held")) return "its amounts add up to more than was paid";
  if (r.startsWith("seller_payable_short")) return "the seller isn't owed that much in the ledger";
  if (r.startsWith("refund_exceeds_held")) return "the refund is more than is held";
  if (r === "already_released_to_seller") return "the money was already released to the seller";
  return r;
};
const DOWNLOADS = [
  { kind: "summary", label: "Summary CSV" },
  { kind: "journal", label: "Journal CSV" },
  { kind: "receipts", label: "Receipts CSV" },
];

const tb = (code: string) => health.value?.trialBalance.find((r) => r.code === code)?.balanceSen ?? 0;
const headline = computed(() => [
  { label: "Held under Buyer Protection", sen: -tb("liability:buyer_protection_held"), hint: "Paid, not yet released" },
  { label: "Owed to sellers", sen: -tb("liability:seller_payable"), hint: "Released, not yet requested" },
  { label: "Payouts in transit", sen: -tb("liability:payout_in_transit"), hint: "Requested or sent, not confirmed" },
  { label: "Refunds owed", sen: -tb("liability:refund_payable"), hint: "Duplicate payments to return" },
]);
const postedCount = computed(() => Object.values(syncReport.value?.posted ?? {}).reduce((t, n) => t + n, 0));

const msg = (e: any, fallback: string) => e?.data?.message || e?.message || fallback;

const loadHealth = async () => {
  loadingHealth.value = true;
  try {
    health.value = await mcFetch<Health>("/api/mc/ledger/health");
  } catch (e: any) {
    error.value = msg(e, "Couldn't check the books.");
  } finally {
    loadingHealth.value = false;
  }
};

const loadSummary = async () => {
  loadingSummary.value = true;
  error.value = "";
  try {
    summary.value = await mcFetch<Summary>("/api/mc/ledger/report", { query: { kind: "summary", from: from.value, to: to.value } });
  } catch (e: any) {
    error.value = msg(e, "Couldn't load the period.");
  } finally {
    loadingSummary.value = false;
  }
};

const sync = async () => {
  syncing.value = true;
  error.value = "";
  try {
    syncReport.value = await mcFetch<SyncReport>("/api/mc/ledger/sync", { method: "POST" });
    await Promise.all([loadHealth(), loadSummary()]);
  } catch (e: any) {
    error.value = msg(e, "Couldn't update the books.");
  } finally {
    syncing.value = false;
  }
};

const download = async (kind: string) => {
  downloading.value = kind;
  error.value = "";
  try {
    const query: Record<string, string> = { kind, from: from.value, to: to.value, format: "csv" };
    if (kind === "seller") query.uid = sellerUid.value;
    const text = await mcFetch<string>("/api/mc/ledger/report", { query, responseType: "text" });
    const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `tcgo-${kind}-${from.value}-to-${to.value}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (e: any) {
    error.value = msg(e, "Couldn't prepare the file.");
  } finally {
    downloading.value = null;
  }
};

const checkStatement = async (ev: Event) => {
  const file = (ev.target as HTMLInputElement).files?.[0];
  if (!file) return;
  checking.value = true;
  error.value = "";
  statement.value = null;
  try {
    statement.value = await mcFetch("/api/mc/ledger/statement", {
      method: "POST",
      body: { csv: await file.text(), from: from.value, to: to.value },
    });
  } catch (e: any) {
    error.value = msg(e, "Couldn't check the statement.");
  } finally {
    checking.value = false;
    (ev.target as HTMLInputElement).value = "";
  }
};

const fmt = (sen: number) =>
  (Number(sen || 0) / 100).toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

onMounted(() => {
  loadHealth();
  loadSummary();
});
</script>
