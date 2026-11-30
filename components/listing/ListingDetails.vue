<template>
  <!-- Description, condition notes and the "Card details" table, shared by
       shop listings and auctions. Each part shows only when it has content. -->
  <div>
    <section v-if="description" class="mt-8">
      <h2 class="text-sm font-semibold text-ink dark:text-white">From the seller</h2>
      <p class="mt-2 text-sm leading-relaxed text-ink-subtle dark:text-zinc-300 whitespace-pre-line">{{ description }}</p>
    </section>

    <section v-if="defects?.length" class="mt-8">
      <h2 class="text-sm font-semibold text-ink dark:text-white">Condition notes</h2>
      <ul class="mt-2 space-y-1">
        <li
          v-for="d in defects"
          :key="d"
          class="flex items-start gap-2 text-sm text-ink-subtle dark:text-zinc-300"
        >
          <span class="mt-[7px] w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
          {{ d }}
        </li>
      </ul>
    </section>

    <!-- Auctions put their bid history here, between notes and details. -->
    <slot />

    <section v-if="rows.length" class="mt-8">
      <h2 class="text-sm font-semibold text-ink dark:text-white">Card details</h2>
      <dl class="mt-2 divide-y divide-black/[0.06] dark:divide-white/[0.06] text-sm">
        <div v-for="row in rows" :key="row.label" class="flex justify-between gap-4 py-2">
          <dt class="text-ink-muted dark:text-zinc-400">{{ row.label }}</dt>
          <dd class="text-right font-medium text-ink dark:text-white">{{ row.value }}</dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { DetailRow } from "~/shared/listing-details";

defineProps<{
  rows: DetailRow[];
  description?: string | null;
  defects?: string[] | null;
}>();
</script>
