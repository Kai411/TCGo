<template>
  <!-- Title, the plain "Set · number" line, and share / save. Shared by shop
       listings and auctions. -->
  <div class="flex items-start justify-between gap-3">
    <div class="min-w-0">
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-ink dark:text-white text-balance">
        {{ title }}
      </h1>
      <p v-if="subtitle" class="mt-1.5 text-base text-ink-muted dark:text-zinc-400">{{ subtitle }}</p>
    </div>
    <div v-if="actions" class="flex items-center gap-0.5 shrink-0 -mr-1.5 text-ink-muted dark:text-zinc-400">
      <button
        type="button"
        @click="emit('share')"
        :aria-label="copied ? 'Link copied' : `Share ${itemType === 'auction' ? 'auction' : 'listing'}`"
        class="w-10 h-10 rounded-full flex items-center justify-center hover:text-ink dark:hover:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
      >
        <svg v-if="!copied" class="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" />
          <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
        </svg>
        <svg v-else class="w-[18px] h-[18px] text-emerald-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </button>
      <FavouriteButton :item-id="itemId" :item-type="itemType" size="md" />
    </div>
  </div>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    title: string;
    subtitle?: string;
    itemId: string;
    itemType: "card" | "auction";
    /** Share and save icons; off on your own listing. */
    actions?: boolean;
    copied?: boolean;
  }>(),
  { actions: true, copied: false, subtitle: "" },
);
const emit = defineEmits<{ share: [] }>();
</script>
