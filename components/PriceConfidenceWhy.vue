<template>
  <!-- Low or no confidence says why up front: the ? alone is easy to miss,
       and this is when the reason matters. -->
  <p
    v-if="!open && note"
    class="mt-2 max-w-sm text-caption leading-relaxed text-amber-700 dark:text-amber-300"
  >
    {{ note }}
    <button
      type="button"
      class="font-semibold underline underline-offset-2"
      :aria-controls="id"
      @click="open = true"
    >
      Why?
    </button>
  </p>
  <div
    v-if="open"
    :id="id"
    class="mt-2 max-w-sm rounded-xl border border-black/[0.08] bg-canvas-sunken p-3 dark:border-white/[0.10] dark:bg-white/[0.04]"
  >
    <p class="text-micro font-semibold text-ink-soft dark:text-zinc-500">
      Why {{ CONFIDENCE_LABEL[confidence.level].toLowerCase() }}
    </p>
    <ul class="mt-1.5 space-y-1">
      <li
        v-for="reason in confidence.reasons"
        :key="reason"
        class="flex gap-1.5 text-caption leading-relaxed text-ink-muted dark:text-zinc-300"
      >
        <span
          class="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-current opacity-50"
          aria-hidden="true"
        />
        <span>{{ reason }}</span>
      </li>
    </ul>
    <p
      class="mt-2 border-t border-black/[0.06] pt-2 text-micro leading-relaxed text-ink-soft dark:border-white/[0.08] dark:text-zinc-500"
    >
      A guide, not an appraisal. We weigh how recently the price was checked,
      how steady it has been, and whether live listings agree.
    </p>
  </div>
</template>

<script setup lang="ts">
/**
 * The "why" under the Dex card page's confidence chip: a one-line note when
 * confidence is low, and the full list of reasons when the ? is tapped. The
 * phone and desktop headers both use it, so the wording lives in one place.
 */
import { CONFIDENCE_LABEL, type Confidence } from "~/shared/price-confidence";

defineProps<{ confidence: Confidence; note: string; id: string }>();
const open = defineModel<boolean>("open", { required: true });
</script>
