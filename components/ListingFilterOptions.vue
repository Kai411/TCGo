<template>
  <!-- Game -->
  <div v-if="group === 'game'" class="flex flex-wrap" :class="gap">
    <ListingFilterPill
      v-for="{ type, count } in tcgCounts ?? []"
      :key="type"
      :size="pill"
      :active="filters.tcg.value === type"
      @click="filters.tcg.value = type"
    >{{ type }} <span class="ml-0.5 opacity-60 tabular-nums">{{ count }}</span></ListingFilterPill>
  </div>

  <!-- Status (auctions) -->
  <div v-else-if="group === 'status'" class="flex flex-wrap" :class="gap">
    <ListingFilterPill
      v-for="o in STATUS_OPTIONS"
      :key="o.value"
      :size="pill"
      :active="filters.statuses.value.includes(o.value)"
      @click="toggle(filters.statuses, o.value)"
    >{{ o.label }}</ListingFilterPill>
  </div>

  <!-- Time left (auctions) -->
  <div v-else-if="group === 'time'" class="flex flex-wrap" :class="gap">
    <ListingFilterPill
      v-for="o in TIME_LEFT_OPTIONS"
      :key="o.value"
      :size="pill"
      :active="filters.timeBuckets.value.includes(o.value)"
      @click="toggle(filters.timeBuckets, o.value)"
    >{{ o.label }}</ListingFilterPill>
  </div>

  <!-- Price range -->
  <div v-else-if="group === 'price'" class="flex items-center gap-2">
    <input
      type="number" inputmode="decimal" min="0" placeholder="Min" aria-label="Minimum price (RM)"
      :value="filters.priceMin.value ?? ''"
      @input="onPriceInput($event, 'min')"
      class="no-spin flex-1 min-w-0"
      :class="field"
    />
    <span class="text-xs text-ink-soft dark:text-zinc-500" aria-hidden="true">–</span>
    <input
      type="number" inputmode="decimal" min="0" placeholder="Max" aria-label="Maximum price (RM)"
      :value="filters.priceMax.value ?? ''"
      @input="onPriceInput($event, 'max')"
      class="no-spin flex-1 min-w-0"
      :class="field"
    />
  </div>

  <!-- Set name -->
  <input
    v-else-if="group === 'set'"
    type="search" enterkeyhint="done" placeholder="Search set name" aria-label="Set name"
    v-model="filters.setQuery.value"
    class="w-full"
    :class="field"
  />

  <!-- Product type -->
  <div v-else-if="group === 'product'" class="flex flex-wrap" :class="gap">
    <ListingFilterPill
      v-for="t in PRODUCT_TYPES" :key="t" :size="pill"
      :active="filters.productTypes.value.includes(t as any)"
      @click="toggle(filters.productTypes, t)"
    >{{ t }}</ListingFilterPill>
  </div>

  <!-- Condition -->
  <div v-else-if="group === 'condition'" class="flex flex-wrap" :class="gap">
    <ListingFilterPill
      v-for="c in UNGRADED_CONDITIONS" :key="c" :size="pill"
      :active="filters.conditions.value.includes(c)"
      @click="toggle(filters.conditions, c)"
    >{{ shortCondition(c) }}</ListingFilterPill>
  </div>

  <!-- Language -->
  <div v-else-if="group === 'language'" class="flex flex-wrap" :class="gap">
    <ListingFilterPill
      v-for="l in CARD_LANGUAGES" :key="l.code" :size="pill"
      :active="filters.languages.value.includes(l.code)"
      @click="toggle(filters.languages, l.code)"
    >{{ l.code }}</ListingFilterPill>
  </div>
</template>

<script setup lang="ts">
/**
 * The controls inside one filter group. The desktop rail and the phone sheet
 * both render groups through this, so the shop and auctions pages show the
 * same options with the same labels in both places.
 */
import {
  PRODUCT_TYPES,
  UNGRADED_CONDITIONS,
  CARD_LANGUAGES,
} from "~/composables/useCardConstants";
import type { ListingFilters } from "~/composables/useListingFilters";
import {
  STATUS_OPTIONS,
  TIME_LEFT_OPTIONS,
  shortCondition,
} from "~/shared/listing-filters";

const props = defineProps<{
  filters: ListingFilters;
  group: string;
  tcgCounts?: { type: string; count: number }[];
  /** Desktop rail: smaller pills and inputs. */
  compact?: boolean;
}>();

const pill = computed(() => (props.compact ? "sm" : "md"));
const gap = computed(() => (props.compact ? "gap-1.5" : "gap-2"));
// 16px text on phones so iOS doesn't zoom into the field on focus.
const field = computed(() => [
  "rounded-lg border border-gray-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-ink dark:text-white placeholder:text-ink-soft dark:placeholder:text-zinc-500 focus:outline-none focus:border-ink dark:focus:border-white transition-colors",
  props.compact ? "px-2.5 py-1.5 text-label" : "px-3 py-2.5 text-base",
]);

const toggle = <T,>(arr: { value: T[] }, v: T) => {
  const i = arr.value.indexOf(v);
  if (i >= 0) arr.value.splice(i, 1);
  else arr.value.push(v);
};

const onPriceInput = (e: Event, which: "min" | "max") => {
  const raw = (e.target as HTMLInputElement).value;
  const n = raw === "" ? null : Math.abs(Number(raw));
  const v = n != null && Number.isFinite(n) ? n : null;
  if (which === "min") props.filters.priceMin.value = v;
  else props.filters.priceMax.value = v;
};
</script>

<style scoped>
.no-spin::-webkit-outer-spin-button,
.no-spin::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.no-spin {
  -moz-appearance: textfield;
  appearance: textfield;
}
</style>
