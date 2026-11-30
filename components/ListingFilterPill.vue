<template>
  <button
    type="button"
    @click="$emit('click')"
    :aria-pressed="!!active"
    class="rounded-full font-semibold transition-[color,background-color,transform] duration-150 active:scale-[0.97]"
    :class="[
      size === 'sm'
        ? 'px-2.5 py-1 text-micro'
        : 'px-3.5 py-2 text-xs',
      active
        ? 'bg-ink text-white dark:bg-white dark:text-ink'
        : 'bg-black/[0.04] text-ink-muted dark:bg-white/[0.06] dark:text-zinc-300 hover:text-ink dark:hover:text-white',
    ]"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
defineProps<{ active?: boolean; size?: 'sm' | 'md' }>();
defineEmits<{ (e: "click"): void }>();
</script>
