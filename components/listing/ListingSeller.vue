<template>
  <!-- Seller strip, shared by shop listings and auctions: avatar, @handle,
       verified tick, and the legally required disclosure line (the seller's
       name, or business name and SSM number). Auctions add a chat icon,
       because they have no Chat with seller button of their own. -->
  <div class="surface rounded-2xl p-4 flex items-center gap-3">
    <NuxtLink :to="`/profile/${uid}`" class="shrink-0" tabindex="-1" aria-hidden="true">
      <img v-if="s.photoURL" :src="s.photoURL" alt="" class="w-10 h-10 sm:w-12 sm:h-12 rounded-full object-cover" />
      <div
        v-else
        class="w-10 h-10 sm:w-12 sm:h-12 rounded-full flex items-center justify-center bg-black/[0.06] dark:bg-white/[0.08] text-ink-muted dark:text-zinc-400 font-bold"
      >
        {{ (handle || "?").charAt(0).toUpperCase() }}
      </div>
    </NuxtLink>
    <div class="flex-1 min-w-0">
      <p class="flex items-center gap-1 min-w-0">
        <NuxtLink
          :to="`/profile/${uid}`"
          class="truncate font-semibold text-ink dark:text-white hover:underline underline-offset-2"
        >@{{ handle }}</NuxtLink>
        <svg
          v-if="verified"
          class="w-4 h-4 shrink-0 text-sky-500"
          viewBox="0 0 20 20"
          fill="currentColor"
          role="img"
          aria-label="Identity verified"
        >
          <title>Identity verified</title>
          <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clip-rule="evenodd" />
        </svg>
      </p>
      <p v-if="s.disclosure" class="mt-0.5 text-sm text-ink-muted dark:text-zinc-400 break-words">
        {{ s.disclosure.name }}<template v-if="s.disclosure.type === 'business' && s.disclosure.ssmNumber"> · SSM <span class="tabular-nums">{{ s.disclosure.ssmNumber }}</span></template>
      </p>
    </div>
    <button
      v-if="chatProductId && !isSelf"
      type="button"
      aria-label="Chat with seller"
      class="shrink-0 -mr-1 w-9 h-9 inline-flex items-center justify-center rounded-full border border-black/[0.10] dark:border-white/[0.12] text-ink dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-[background-color,transform] duration-150 active:scale-95"
      @click="openChat"
    >
      <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>
    </button>
    <NuxtLink
      :to="`/profile/${uid}`"
      class="shrink-0 h-9 px-3 inline-flex items-center rounded-full text-sm font-semibold border border-black/[0.10] dark:border-white/[0.12] text-ink dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-[background-color,transform] duration-150 active:scale-[0.97]"
    >
      View shop
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  uid: string;
  handle: string;
  /** Shows a chat icon that opens the conversation with this item attached. */
  chatProductId?: string;
  chatProductKind?: "listing" | "auction";
}>();

const { user } = useAuth();
const { requireSignIn } = useSignInGate();
const isSelf = computed(() => !!user.value && user.value.uid === props.uid);
// Same as MessageButton: opens the conversation with this item attached.
const openChat = () => {
  if (!props.chatProductId || !requireSignIn()) return;
  navigateTo({
    path: `/messages/${props.uid}`,
    query: { product: props.chatProductId, kind: props.chatProductKind ?? "listing" },
  });
};

const s = useSellerSummary(toRef(props, "uid"));
// An individual's disclosed name comes from their verified MyKad, so it
// counts as verified for signed-out visitors who can't read users/{uid}.
const verified = computed(() => s.value.kycVerified || s.value.disclosure?.type === "individual");
</script>
