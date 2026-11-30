<!--
  Preview of TcgoLoader (not linked anywhere, noindex). Shows every size of
  both variants on the current theme. Safe to delete once the loader is in
  use on real pages.
-->
<template>
  <div class="container mx-auto px-4 py-8 max-w-3xl">
    <h1 class="text-xl font-bold text-ink dark:text-white">Loading logo</h1>
    <p class="mt-1 text-sm text-ink-muted dark:text-ink-soft">
      TcgoLoader (wordmark and mark) and DexLoader. Turn on reduced motion to see the
      gentler pulse.
    </p>

    <section class="mt-8 rounded-2xl bg-white dark:bg-night-raised p-8 flex items-center justify-center min-h-[200px]">
      <TcgoLoader size="xl" />
    </section>

    <h2 class="mt-8 text-sm font-semibold text-ink dark:text-white">Wordmark</h2>
    <div class="mt-3 flex flex-wrap items-end gap-6 rounded-2xl bg-white dark:bg-night-raised p-6">
      <div v-for="s in sizes" :key="s" class="flex flex-col items-center gap-2">
        <TcgoLoader :size="s" />
        <span class="text-xs text-ink-muted dark:text-ink-soft">{{ s }}</span>
      </div>
    </div>

    <h2 class="mt-8 text-sm font-semibold text-ink dark:text-white">Mark</h2>
    <div class="mt-3 flex flex-wrap items-end gap-6 rounded-2xl bg-white dark:bg-night-raised p-6">
      <div v-for="s in sizes" :key="s" class="flex flex-col items-center gap-2">
        <TcgoLoader variant="mark" :size="s" />
        <span class="text-xs text-ink-muted dark:text-ink-soft">{{ s }}</span>
      </div>
    </div>

    <h2 class="mt-8 text-sm font-semibold text-ink dark:text-white">Dex</h2>
    <section class="mt-3 rounded-2xl bg-white dark:bg-night-raised p-8 flex flex-wrap items-center justify-center gap-x-10 gap-y-8 min-h-[200px]">
      <DexLoader size="xl" />
      <DexLoader size="xl" tile />
    </section>
    <div class="mt-3 flex flex-wrap items-end gap-6 rounded-2xl bg-white dark:bg-night-raised p-6">
      <div v-for="s in sizes" :key="s" class="flex flex-col items-center gap-2">
        <DexLoader :size="s" />
        <span class="text-xs text-ink-muted dark:text-ink-soft">{{ s }}</span>
      </div>
    </div>

    <h2 class="mt-8 text-sm font-semibold text-ink dark:text-white">In a button</h2>
    <div class="mt-3 rounded-2xl bg-white dark:bg-night-raised p-6">
      <button
        type="button"
        disabled
        class="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-ink text-white dark:bg-white dark:text-ink font-semibold text-sm"
      >
        <TcgoLoader variant="mark" size="xs" label="Saving" />
        Saving…
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
const sizes = ["xs", "sm", "md", "lg", "xl"] as const;

useHead({
  title: "Loading logo",
  meta: [{ name: "robots", content: "noindex, nofollow" }],
});
</script>
