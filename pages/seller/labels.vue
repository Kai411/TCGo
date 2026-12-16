<template>
  <!-- The page chrome follows the site theme. The label preview is a sheet of
       paper: it stays white with black text in both themes, because that is
       exactly what prints (and what the thermal PNGs contain). -->
  <div class="labels-page min-h-[100dvh] bg-canvas text-ink dark:bg-canvas-inverse dark:text-zinc-100">
    <!-- Toolbar (hidden when printing) -->
    <header
      class="no-print sticky top-0 z-10 border-b border-black/[0.06] dark:border-white/[0.08] bg-canvas/85 dark:bg-canvas-inverse/85 backdrop-blur-md pt-[env(safe-area-inset-top)]"
    >
      <div class="max-w-[calc(210mm+3rem)] mx-auto px-2 sm:px-6 h-14 flex items-center gap-2">
        <NuxtLink
          to="/seller/items"
          aria-label="Back to items"
          class="lbl-press w-11 h-11 -ml-0.5 inline-flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-black/[0.04] dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.06] shrink-0"
        >
          <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>
        </NuxtLink>

        <div class="min-w-0 flex-1">
          <h1 class="text-[15px] font-semibold leading-tight truncate">Print labels</h1>
          <p class="text-xs text-ink-muted dark:text-zinc-400 tabular-nums leading-tight">
            <template v-if="ready">{{ labelCards.length }} label{{ labelCards.length === 1 ? "" : "s" }}</template>
            <template v-else>Preparing…</template>
          </p>
        </div>

        <button
          v-if="mode === 'sheet'"
          type="button"
          @click="print"
          :disabled="!ready || labelCards.length === 0"
          class="lbl-press h-10 px-4 rounded-full text-sm font-semibold bg-pokemon-red text-white hover:bg-pokemon-red-dark disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-2 shrink-0"
        >
          <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg>
          Print / PDF
        </button>
        <button
          v-else
          type="button"
          @click="downloadAllThermal"
          :disabled="!thermalReady || thermalImages.length === 0 || zipping"
          class="lbl-press h-10 px-4 rounded-full text-sm font-semibold bg-pokemon-red text-white hover:bg-pokemon-red-dark disabled:opacity-40 disabled:pointer-events-none inline-flex items-center gap-2 shrink-0"
        >
          <span v-if="zipping" class="animate-spin rounded-full h-4 w-4 border-2 border-white/40 border-t-white" />
          <svg v-else class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>
          Download ZIP
        </button>
      </div>

      <!-- Controls row: format switch, and the format's own option -->
      <div class="max-w-[calc(210mm+3rem)] mx-auto px-3 sm:px-6 pb-2.5 flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Label format" class="inline-flex p-0.5 rounded-full bg-black/[0.05] dark:bg-white/[0.06]">
          <button
            v-for="m in MODES"
            :key="m.id"
            type="button"
            role="tab"
            :aria-selected="mode === m.id"
            @click="mode = m.id"
            class="h-8 px-3.5 rounded-full text-xs font-semibold transition-colors duration-150"
            :class="mode === m.id
              ? 'bg-white text-ink shadow-sm dark:bg-white/[0.14] dark:text-white'
              : 'text-ink-muted hover:text-ink dark:text-zinc-400 dark:hover:text-white'"
          >{{ m.label }}</button>
        </div>

        <button
          v-if="mode === 'sheet'"
          type="button"
          @click="sheetFit = !sheetFit"
          :aria-pressed="sheetFit"
          class="lbl-press h-8 px-3 rounded-full text-xs font-semibold border border-black/[0.08] text-ink-muted hover:text-ink dark:border-white/[0.10] dark:text-zinc-300 dark:hover:text-white inline-flex items-center gap-1.5"
        >
          <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <template v-if="sheetFit"><path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/></template>
            <template v-else><path d="M4 14h6v6"/><path d="M20 10h-6V4"/><path d="m14 10 7-7"/><path d="m3 21 7-7"/></template>
          </svg>
          {{ sheetFit ? "Actual size" : "Fit width" }}
        </button>
      </div>
    </header>

    <!-- Loading -->
    <div v-if="!ready" class="no-print flex flex-col items-center justify-center py-24 text-ink-muted dark:text-zinc-400">
      <TcgoLoader class="mb-3" label="Generating QR codes" />
      <p class="text-sm">Generating QR codes…</p>
    </div>

    <!-- Empty -->
    <div v-else-if="labelCards.length === 0" class="no-print max-w-sm mx-auto text-center px-6 py-24">
      <div class="mx-auto mb-4 w-12 h-12 rounded-2xl bg-black/[0.04] dark:bg-white/[0.06] flex items-center justify-center text-ink-muted dark:text-zinc-400">
        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg>
      </div>
      <p class="text-sm font-semibold">
        <template v-if="skippedCount">Nothing to print</template>
        <template v-else>No items to print</template>
      </p>
      <p class="mt-1 text-sm text-ink-muted dark:text-zinc-400 text-pretty">
        <template v-if="skippedCount">
          {{ skippedCount }} selected {{ skippedCount === 1 ? "item has" : "items have" }} already sold.
        </template>
        <template v-else>Select items on your Items page, then tap Labels.</template>
      </p>
      <NuxtLink to="/seller/items" class="lbl-press mt-5 inline-flex h-10 items-center px-4 rounded-full text-sm font-semibold border border-black/[0.08] dark:border-white/[0.10] hover:bg-black/[0.03] dark:hover:bg-white/[0.05]">Back to items</NuxtLink>
    </div>

    <template v-else>
      <p
        v-if="skippedCount"
        role="status"
        class="no-print max-w-[calc(210mm+3rem)] mx-auto px-4 sm:px-6 pt-3 text-xs text-amber-700 dark:text-amber-400"
      >
        {{ skippedCount }} sold {{ skippedCount === 1 ? "item was" : "items were" }} skipped.
      </p>

      <!-- A4 SHEET MODE -->
      <div v-if="mode === 'sheet'" class="sheet-scroll overflow-auto px-3 sm:px-6 py-4 sm:py-8">
        <div
          class="print-sheet mx-auto bg-white text-black p-4 rounded-sm shadow-[0_1px_2px_rgba(0,0,0,0.06),0_8px_28px_-6px_rgba(0,0,0,0.14)] ring-1 ring-black/[0.06] dark:shadow-[0_8px_32px_-4px_rgba(0,0,0,0.6)] dark:ring-white/[0.08]"
          :style="sheetFit ? 'width:100%;max-width:210mm' : 'width:210mm'"
        >
          <div class="grid grid-cols-3 gap-2">
            <div
              v-for="l in labelCards"
              :key="l.id"
              class="label flex gap-2 items-center border border-gray-300 rounded p-2 break-inside-avoid"
            >
              <img :src="l.qr" :alt="`QR ${l.id}`" class="w-[64px] h-[64px] shrink-0" />
              <div class="min-w-0 flex-1">
                <p class="text-[11px] font-bold leading-tight line-clamp-2 break-words">{{ l.cardName }}</p>
                <p class="text-[9px] text-gray-600 truncate">{{ l.sub }}</p>
                <div class="flex items-center justify-between mt-0.5">
                  <span class="text-[9px] text-gray-500">{{ l.condition || "—" }}</span>
                  <span class="text-[11px] font-extrabold tabular-nums">RM {{ l.price }}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <p class="no-print mt-4 text-center text-xs text-ink-muted dark:text-zinc-500">
          A4, 3 labels per row. In the print dialog, choose Save as PDF to keep a copy.
        </p>
      </div>

      <!-- THERMAL MODE -->
      <div v-else class="no-print max-w-[calc(210mm+3rem)] mx-auto px-4 sm:px-6 py-4 sm:py-6">
        <p class="text-xs font-semibold text-ink-muted dark:text-zinc-400 mb-2">Label size</p>
        <div class="grid grid-cols-3 sm:inline-grid sm:auto-cols-max sm:grid-flow-col gap-2 mb-4">
          <button
            v-for="s in THERMAL_SIZES"
            :key="s.id"
            type="button"
            @click="thermalSize = s.id"
            :aria-pressed="thermalSize === s.id"
            class="lbl-press h-10 sm:h-9 px-3 rounded-full text-xs whitespace-nowrap font-semibold border tabular-nums transition-colors duration-150"
            :class="thermalSize === s.id
              ? 'border-pokemon-red text-pokemon-red bg-pokemon-red/[0.06] dark:bg-pokemon-red/[0.12] dark:text-red-400 dark:border-red-400/60'
              : 'border-black/[0.08] text-ink-muted hover:text-ink dark:border-white/[0.10] dark:text-zinc-300 dark:hover:text-white'"
          >{{ s.label }}</button>
        </div>

        <p class="text-xs text-ink-muted dark:text-zinc-400 mb-5 max-w-prose text-pretty">
          One PNG per label, sized for thermal label printers (Niimbot, Brother, Phomemo…).
          Download the ZIP and print the images from your printer's app.
        </p>

        <div v-if="!thermalReady" class="flex justify-center py-16">
          <TcgoLoader />
        </div>
        <div v-else class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          <div
            v-for="img in thermalImages"
            :key="img.id"
            class="rounded-xl p-2 bg-white dark:bg-night-raised border border-black/[0.06] dark:border-white/[0.08]"
          >
            <img :src="img.dataUrl" :alt="img.name" class="w-full rounded-sm bg-white ring-1 ring-black/[0.06]" />
            <a
              :href="img.dataUrl"
              :download="img.file"
              class="mt-1.5 flex h-9 items-center justify-center rounded-lg text-xs font-semibold text-pokemon-red dark:text-red-400 hover:bg-pokemon-red/[0.06]"
            >Download</a>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { formatMoney } from "~/shared/format-money";
import type { InventoryItem } from "~/composables/useInventory";

definePageMeta({ layout: false });
useHead({ title: "Print labels | TCGo" });

const { user } = useAuth();
const { items, listenMyInventory, labelQueue } = useInventory();

onMounted(() => {
  if (user.value) listenMyInventory();
  // On phones the A4 sheet is unreadable shrunk to fit — default to actual
  // size (scrollable). Desktop is wide enough, so keep fit-width there.
  if (import.meta.client && window.innerWidth < 1024) sheetFit.value = false;
});
watch(user, (u) => {
  if (u) listenMyInventory();
});

const MODES = [
  { id: "sheet", label: "A4 sheet" },
  { id: "thermal", label: "Thermal" },
] as const;
const mode = ref<"sheet" | "thermal">("sheet");
// On-screen sizing for the A4 preview: fit the device width by default, or
// show it at actual size (scrollable) for close inspection. Print is forced
// to full page width regardless (see print CSS).
const sheetFit = ref(true);

// Anything the seller still physically holds can be labelled. That includes
// `listed` items — being on the shop doesn't mean the card has left the
// drawer, and a listed card is exactly the one you want a price/QR label on.
// Only `sold` is genuinely gone.
const isLabelable = (i: InventoryItem) => i.status !== "sold";

// Narrowed further by the queue set from the Items page, if any.
const targetItems = computed<InventoryItem[]>(() => {
  let base = items.value.filter(isLabelable);
  if (labelQueue.value.length) {
    const set = new Set(labelQueue.value);
    base = base.filter((i) => set.has(i.id));
  }
  return base;
});

// The Items page lets you select any row, so a queue can contain sold items.
// They used to be dropped silently, which looked like the label feature was
// broken rather than the selection being ineligible.
const skippedCount = computed(() => {
  if (!labelQueue.value.length) return 0;
  const set = new Set(labelQueue.value);
  return items.value.filter((i) => set.has(i.id) && !isLabelable(i)).length;
});

interface LabelCard {
  id: string;
  cardName: string;
  sub: string;
  setName: string;
  number: string;
  condition: string;
  price: string;
  qr: string;
}
const labelCards = ref<LabelCard[]>([]);
const ready = ref(false);

const generate = async (list: InventoryItem[]) => {
  ready.value = false;
  if (!list.length) {
    labelCards.value = [];
    ready.value = true;
    return;
  }
  const mod: any = await import("qrcode");
  const QRCode = mod.default ?? mod;
  const out: LabelCard[] = [];
  for (const item of list) {
    let qr = "";
    try {
      qr = await QRCode.toDataURL(`tcgo:inv:${item.id}`, { margin: 0, width: 160, errorCorrectionLevel: "M" });
    } catch {}
    out.push({
      id: item.id,
      cardName: item.cardName,
      sub: [item.setName, item.number].filter(Boolean).join(" · "),
      setName: item.setName || "",
      number: item.number || "",
      condition: item.condition,
      price: formatMoney(item.listPrice || 0),
      qr,
    });
  }
  labelCards.value = out;
  ready.value = true;
};

watch(targetItems, (list) => generate(list), { immediate: true });

const print = () => window.print();

// ── Thermal label rendering ──────────────────────────────────────────
// Portrait labels (taller than wide) — applied vertically on the card to
// maximise the QR and give name/price the full width.
const THERMAL_SIZES = [
  { id: "30x40", label: "30 × 40 mm", w: 30, h: 40 },
  { id: "40x50", label: "40 × 50 mm", w: 40, h: 50 },
  { id: "30x50", label: "30 × 50 mm", w: 30, h: 50 },
];
const thermalSize = ref("30x40");
const thermalImages = ref<{ id: string; name: string; file: string; dataUrl: string }[]>([]);
const thermalReady = ref(false);
const zipping = ref(false);

const loadImage = (src: string): Promise<HTMLImageElement> =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    img.src = src;
  });

const fitText = (ctx: CanvasRenderingContext2D, text: string, maxW: number): string => {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
};
const wrapText = (ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] => {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? cur + " " + w : w;
    if (ctx.measureText(test).width <= maxW) cur = test;
    else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length) lines[lines.length - 1] = fitText(ctx, lines[lines.length - 1], maxW);
  return lines.slice(0, maxLines);
};

// Shrink a font until the text fits maxW (down to a floor).
const fitFont = (ctx: CanvasRenderingContext2D, text: string, maxW: number, startPx: number, weight = "bold"): number => {
  let px = startPx;
  ctx.font = `${weight} ${px}px sans-serif`;
  while (px > 9 && ctx.measureText(text).width > maxW) {
    px -= 1;
    ctx.font = `${weight} ${px}px sans-serif`;
  }
  return px;
};

// Strip TCGPlayer's " - 222/193" style suffix from product names — the
// number is shown on its own line, and the suffix wastes a whole name line
// on small labels.
const stripNumberSuffix = (name: string): string =>
  name.replace(/\s+-\s+\S*\d\S*$/, "").trim() || name;

// Condensed condition for labels: "Near Mint (NM)" → "NM".
const condShort = (condition: string): string => {
  const m = condition.match(/\(([^)]+)\)/);
  return m ? m[1] : condition;
};

// Portrait label, strict top-to-bottom flow so nothing can overlap:
// the text block (name / number·set / condition / price) is measured first,
// then the QR flexes to fill whatever height remains above it.
const renderThermal = async (card: LabelCard, mmW: number, mmH: number): Promise<string> => {
  const DPMM = 8; // ~203 dpi (thermal native)
  const W = Math.round(mmW * DPMM);
  const H = Math.round(mmH * DPMM);
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return "";
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "top";
  ctx.textAlign = "center";

  const pad = Math.round(Math.min(W, H) * 0.06);
  const innerW = W - pad * 2;
  const cx = Math.round(W / 2);
  const gap = Math.round(H * 0.012);

  // ── Measure the text block ──────────────────────────────────────────
  const name = stripNumberSuffix(card.cardName);
  const nameFont = Math.round(H * 0.07);
  ctx.font = `bold ${nameFont}px sans-serif`;
  const nameLines = wrapText(ctx, name, innerW, 2);
  const nameLineH = Math.round(nameFont * 1.15);

  // Number leads so end-truncation eats the set name, never the number.
  const infoStr = [card.number, card.setName].filter(Boolean).join(" · ");
  const infoFont = Math.round(H * 0.048);
  const condStr = card.condition ? condShort(card.condition) : "";
  const condFont = infoFont;

  const priceStr = `RM ${card.price}`;
  const priceFont = fitFont(ctx, priceStr, innerW, Math.round(H * 0.115));

  let textH = nameLines.length * nameLineH;
  if (infoStr) textH += gap + Math.round(infoFont * 1.15);
  if (condStr) textH += gap + Math.round(condFont * 1.15);
  textH += gap * 2 + Math.round(priceFont * 1.1);

  // ── QR flexes into the remaining height ─────────────────────────────
  const qrAvail = H - pad * 2 - textH - gap * 2;
  const qrSize = Math.max(48, Math.min(innerW, qrAvail));
  const qrX = Math.round((W - qrSize) / 2);
  // Center the QR within its available band.
  const qrY = pad + Math.max(0, Math.round((qrAvail - qrSize) / 2));
  if (card.qr) {
    const img = await loadImage(card.qr);
    ctx.drawImage(img, qrX, qrY, qrSize, qrSize);
  }

  // ── Text flow, top-down from below the QR band ──────────────────────
  let y = pad + Math.max(qrAvail, qrSize) + gap * 2;

  ctx.fillStyle = "#000";
  ctx.font = `bold ${nameFont}px sans-serif`;
  for (const ln of nameLines) {
    ctx.fillText(ln, cx, y);
    y += nameLineH;
  }

  if (infoStr) {
    y += gap;
    ctx.font = `${infoFont}px sans-serif`;
    ctx.fillStyle = "#555";
    ctx.fillText(fitText(ctx, infoStr, innerW), cx, y);
    y += Math.round(infoFont * 1.15);
  }

  if (condStr) {
    y += gap;
    ctx.font = `${condFont}px sans-serif`;
    ctx.fillStyle = "#777";
    ctx.fillText(fitText(ctx, condStr, innerW), cx, y);
    y += Math.round(condFont * 1.15);
  }

  y += gap * 2;
  ctx.font = `bold ${priceFont}px sans-serif`;
  ctx.fillStyle = "#000";
  ctx.fillText(priceStr, cx, y);

  ctx.textAlign = "left";
  return cv.toDataURL("image/png");
};

const safeName = (s: string) => s.replace(/[^a-z0-9]+/gi, "_").slice(0, 40) || "label";

const buildThermal = async () => {
  if (!labelCards.value.length) {
    thermalImages.value = [];
    thermalReady.value = true;
    return;
  }
  thermalReady.value = false;
  const size = THERMAL_SIZES.find((s) => s.id === thermalSize.value) || THERMAL_SIZES[0];
  const out: { id: string; name: string; file: string; dataUrl: string }[] = [];
  for (let i = 0; i < labelCards.value.length; i++) {
    const card = labelCards.value[i];
    const dataUrl = await renderThermal(card, size.w, size.h);
    out.push({
      id: card.id,
      name: card.cardName,
      file: `${String(i + 1).padStart(3, "0")}_${safeName(card.cardName)}.png`,
      dataUrl,
    });
  }
  thermalImages.value = out;
  thermalReady.value = true;
};

// Rebuild thermal images when entering thermal mode, changing size, or when
// the underlying labels (re)generate.
watch([mode, thermalSize, labelCards], () => {
  if (mode.value === "thermal" && ready.value) buildThermal();
});

const downloadAllThermal = async () => {
  if (!thermalImages.value.length || zipping.value) return;
  zipping.value = true;
  try {
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    for (const img of thermalImages.value) {
      const b64 = img.dataUrl.split(",")[1];
      if (b64) zip.file(img.file, b64, { base64: true });
    }
    const blob = await zip.generateAsync({ type: "blob" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tcgo-labels-${thermalSize.value}.zip`;
    a.click();
    URL.revokeObjectURL(url);
  } catch (e: any) {
    alert(e?.message || "Couldn't build the ZIP.");
  } finally {
    zipping.value = false;
  }
};
</script>

<style>
/* Press feedback: a small scale on tap (Emil Kowalski's design-engineering
   guideline), only on transform so nothing else animates. */
.lbl-press {
  transition-property: transform, background-color, color, border-color;
  transition-duration: 150ms;
  transition-timing-function: cubic-bezier(0.23, 1, 0.32, 1);
}
.lbl-press:active:not(:disabled) {
  transform: scale(0.97);
}
@media print {
  .no-print {
    display: none !important;
  }
  @page {
    size: A4;
    margin: 10mm;
  }
  /* Print is always white paper with black ink, whatever the screen theme. */
  html,
  body,
  .labels-page {
    background: #fff !important;
    color: #000 !important;
    min-height: 0 !important;
  }
  .print-sheet {
    box-shadow: none !important;
    border-radius: 0 !important;
    --tw-ring-shadow: 0 0 #0000 !important;
  }
  .sheet-scroll {
    overflow: visible !important;
    padding: 0 !important;
  }
  .print-sheet {
    padding: 0 !important;
    width: 100% !important;
    max-width: none !important;
  }
  .label {
    break-inside: avoid;
  }
}
</style>
