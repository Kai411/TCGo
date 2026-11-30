<template>
  <Teleport to="body">
    <Transition name="sheet-fade">
      <div
        v-if="open"
        class="fixed inset-0 z-[70] bg-black/40 dark:bg-black/60"
        aria-hidden="true"
        @click="open = false"
      />
    </Transition>
    <Transition name="sheet-slide">
      <div
        v-if="open"
        ref="panel"
        role="dialog"
        aria-modal="true"
        :aria-label="title"
        tabindex="-1"
        class="fixed inset-x-0 bottom-0 z-[71] mx-auto flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-3xl bg-white pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl outline-none dark:bg-night-raised"
        @keydown.esc="open = false"
      >
        <div class="flex justify-center pt-2.5" aria-hidden="true">
          <span class="h-1 w-9 rounded-full bg-black/15 dark:bg-white/20" />
        </div>
        <div class="flex items-center justify-between gap-3 px-5 pb-1 pt-2">
          <p class="text-base font-bold text-ink dark:text-white">{{ title }}</p>
          <button
            type="button"
            class="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-black/[0.05] active:scale-[0.96] dark:text-zinc-400 dark:hover:bg-white/[0.08]"
            aria-label="Close"
            @click="open = false"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </div>
        <div class="overflow-y-auto overscroll-contain px-5">
          <slot />
        </div>
        <!-- Optional pinned actions (e.g. "Clear all" + "Show 24 cards"),
             outside the scroll area so they stay in reach. -->
        <div
          v-if="$slots.footer"
          class="mt-1 border-t border-black/[0.06] px-5 pt-3 dark:border-white/[0.08]"
        >
          <slot name="footer" />
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
/**
 * A phone bottom sheet: dimmed backdrop, slides up, closes on the backdrop,
 * the close button or Escape, and locks the page behind it from scrolling.
 */
defineProps<{ title: string }>();
const open = defineModel<boolean>("open", { required: true });
const panel = ref<HTMLElement | null>(null);

useSheetScrollLock(open);

watch(open, async (isOpen) => {
  if (!isOpen) return;
  await nextTick();
  panel.value?.focus({ preventScroll: true });
});

// Leaving the page with the sheet up must not leave it, or the lock, behind.
const route = useRoute();
watch(() => route.fullPath, () => (open.value = false));
</script>

<style scoped>
/* Enter on a strong ease-out so it answers the tap at once; exit faster. */
.sheet-slide-enter-active {
  transition: transform 280ms cubic-bezier(0.32, 0.72, 0, 1);
}
.sheet-slide-leave-active {
  transition: transform 200ms cubic-bezier(0.32, 0.72, 0, 1);
}
.sheet-slide-enter-from,
.sheet-slide-leave-to {
  transform: translateY(100%);
}
.sheet-fade-enter-active {
  transition: opacity 280ms ease-out;
}
.sheet-fade-leave-active {
  transition: opacity 200ms ease-out;
}
.sheet-fade-enter-from,
.sheet-fade-leave-to {
  opacity: 0;
}
@media (prefers-reduced-motion: reduce) {
  .sheet-slide-enter-active,
  .sheet-slide-leave-active {
    transition: opacity 150ms ease-out;
  }
  .sheet-slide-enter-from,
  .sheet-slide-leave-to {
    transform: none;
    opacity: 0;
  }
}
</style>
