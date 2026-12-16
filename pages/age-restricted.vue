<template>
  <div class="px-4 py-10">
    <div class="mx-auto w-full max-w-md">
      <div class="panel surface rounded-2xl p-6">
        <h1 class="text-2xl font-bold text-ink dark:text-white [text-wrap:balance]">
          Buying and selling start at {{ MINIMUM_AGE }}
        </h1>
        <p class="mt-1.5 text-label text-ink-muted dark:text-zinc-400">
          You told us you're under {{ MINIMUM_AGE }}, so you can't buy, bid, sell or message other
          members on TCGo yet. Under Malaysian law, a deal with someone under {{ MINIMUM_AGE }}
          isn't binding.
        </p>

        <p class="mt-4 text-label font-semibold text-ink dark:text-white">You can still</p>
        <ul class="mt-2 space-y-2 text-label leading-relaxed text-ink-muted dark:text-zinc-400">
          <li class="flex gap-2">
            <span class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-pokemon-red" />
            <span>Browse the shop and auctions.</span>
          </li>
          <li class="flex gap-2">
            <span class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-pokemon-red" />
            <span>Look up card prices in TCGo Dex and track your own collection.</span>
          </li>
        </ul>

        <div class="mt-6 grid gap-2.5">
          <NuxtLink to="/collection" class="btn-primary">Open TCGo Dex</NuxtLink>
          <NuxtLink to="/" class="btn-secondary">Back to the shop</NuxtLink>
        </div>

        <p class="mt-5 text-caption text-ink-soft dark:text-zinc-500">
          Entered the wrong date? Email
          <a :href="`mailto:${HELP_EMAIL}`" class="font-semibold text-pokemon-red hover:underline">{{ HELP_EMAIL }}</a>
          and we'll sort it out.
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
// Where the setup gate sends a member who said they are under 18 when they
// open a page that buys, sells or messages (shared/onboarding.ts needsAdult).
// On the onboarding exempt list, so it can never redirect to itself.
import { MINIMUM_AGE } from "~/shared/age";
import { HELP_EMAIL } from "~/shared/help";

useHead({ title: "Under 18 | TCGo" });
</script>

<style scoped>
.btn-primary {
  @apply w-full inline-flex items-center justify-center rounded-xl bg-pokemon-red
         px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90;
}
.btn-secondary {
  @apply w-full inline-flex items-center justify-center rounded-xl
         border border-black/[0.10] dark:border-white/[0.12] px-4 py-2.5 text-sm font-semibold
         text-ink dark:text-white transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.05];
}
</style>
