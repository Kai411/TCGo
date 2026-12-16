<template>
  <div class="max-w-5xl mx-auto">
    <!-- Loading: same skeleton as a shop listing -->
    <div v-if="loading" class="grid md:grid-cols-2 gap-6 md:gap-10" role="status" aria-label="Loading auction">
      <div class="skeleton aspect-[3.55/5] rounded-2xl w-full max-w-[18rem] mx-auto md:max-w-none" />
      <div class="space-y-4 pt-2">
        <div class="skeleton h-8 w-3/4" />
        <div class="skeleton h-3 w-1/3" />
        <div class="skeleton h-10 w-1/2" />
        <div class="skeleton h-12 w-full rounded-xl" />
        <div class="skeleton h-32 w-full rounded-xl" />
      </div>
    </div>

    <EmptyState
      v-else-if="!auction || auction.hidden"
      headline="This auction isn't available"
      :caption="
        auction?.hidden
          ? 'TCGo took this auction down because it broke the marketplace rules. There are more auctions running.'
          : 'It may have been removed by the seller. There are more auctions running.'
      "
    >
      <NuxtLink
        to="/auctions"
        class="inline-flex items-center px-4 py-2 rounded-full text-sm font-semibold bg-ink text-white dark:bg-white dark:text-ink hover:opacity-90 transition-opacity"
      >
        Back to auctions
      </NuxtLink>
    </EmptyState>

    <template v-else>
      <!-- Breadcrumb, desktop only: on phones the header's back arrow
           does this job. -->
      <nav aria-label="Breadcrumb" class="hidden lg:block min-w-0 mb-6">
        <ol class="flex items-center gap-1.5 text-sm text-ink-muted dark:text-zinc-400">
          <li class="shrink-0">
            <button type="button" @click="goBackToAuctions" class="hover:text-ink dark:hover:text-white transition-colors">Auctions</button>
          </li>
          <li aria-hidden="true" class="text-ink-faint dark:text-zinc-600">/</li>
          <li class="truncate text-ink dark:text-white font-medium" aria-current="page">
            {{ auction.title }}
          </li>
        </ol>
      </nav>

      <div class="grid md:grid-cols-2 gap-6 md:gap-10 md:items-start">
        <ListingGallery
          :images="allImages"
          :alt="auction.cardName"
          :overlay="isEnded ? 'Ended' : null"
        />

        <!-- ── Details ─────────────────────────────────────────────── -->
        <div class="min-w-0">
          <ListingHeader
            :title="auction.title"
            :subtitle="subtitle"
            :item-id="auction.id"
            item-type="auction"
            :copied="copied"
            @share="handleShare"
          />

          <!-- Current bid + clock -->
          <div class="mt-5">
            <p class="text-xs font-medium text-ink-muted dark:text-zinc-400">
              {{ isEnded ? (bids.length ? "Winning bid" : "Starting price") : bids.length ? "Current bid" : "Starting bid" }}
            </p>
            <div class="flex items-baseline gap-2.5">
              <p class="tabular-price text-4xl font-extrabold tracking-tight text-ink dark:text-white">
                RM&nbsp;{{ formatMoney(auction.currentPrice) }}
              </p>
              <span class="text-sm font-semibold text-ink-muted dark:text-zinc-400 tabular-nums">
                {{ bids.length }} {{ bids.length === 1 ? "bid" : "bids" }}
              </span>
            </div>
            <p class="mt-1 text-sm text-ink-muted dark:text-zinc-400">
              RM {{ formatMoney(auction.minIncrement || 1) }} increments
            </p>
            <div
              class="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-semibold tabular-nums"
              :class="isEnded ? 'bg-black/[0.05] dark:bg-white/[0.08] text-ink-muted dark:text-zinc-400' : 'bg-pokemon-red/10 text-pokemon-red'"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
              {{ isEnded ? "Auction ended" : `Ends in ${timeLeft}` }}
            </div>
            <p v-if="antiSnipeActive && !isEnded" class="mt-2 text-xs font-medium text-amber-600 dark:text-amber-400">
              A late bid extended the clock.
            </p>
          </div>

          <!-- Dex market price, for cards picked from the Dex catalogue. -->
          <DexPriceLink v-if="auction.productId" :product-id="auction.productId" class="mt-5" />

          <!-- Bidding -->
          <div class="mt-6 space-y-3">
            <!-- Signed out: the phone bar carries "Sign in to bid" -->
            <button
              v-if="!user && !isEnded"
              type="button"
              @click="goToLogin"
              class="hidden lg:flex w-full items-center justify-center py-3 rounded-xl text-sm font-semibold bg-pokemon-red text-white transition-colors"
            >
              Sign in to bid
            </button>

            <div
              v-else-if="user && !isEnded && isSeller"
              class="surface rounded-xl px-4 py-3 text-sm text-center text-ink-muted dark:text-zinc-400"
            >
              This is your auction. You can't bid on it.
            </div>

            <template v-else-if="user && !isEnded && !isSeller">
              <div
                v-if="isLeadingBidder"
                class="rounded-xl px-4 py-3 bg-emerald-500/10 text-center"
              >
                <p class="text-sm font-semibold text-emerald-700 dark:text-emerald-300">You're the highest bidder</p>
                <p class="mt-0.5 text-xs text-emerald-700/80 dark:text-emerald-300/80">We'll let you know if someone outbids you.</p>
              </div>

              <template v-else>
                <!-- Bid / Auto bid -->
                <div class="grid grid-cols-2 p-1 rounded-xl bg-black/[0.05] dark:bg-white/[0.06]" role="tablist" aria-label="Bid type">
                  <button
                    v-for="m in BID_MODES"
                    :key="m"
                    type="button"
                    role="tab"
                    :aria-selected="bidMode === m"
                    @click="bidMode = m"
                    class="py-2 rounded-lg text-sm font-semibold transition-colors"
                    :class="bidMode === m ? 'bg-white dark:bg-zinc-800 text-ink dark:text-white shadow-sm' : 'text-ink-muted dark:text-zinc-400'"
                  >
                    {{ m === "manual" ? "Bid" : "Auto bid" }}
                  </button>
                </div>

                <p v-if="bidMode === 'manual'" class="text-sm text-ink-muted dark:text-zinc-400">
                  Your bid will be
                  <span class="font-semibold text-ink dark:text-white tabular-nums">RM {{ formatMoney(minBidAmount) }}</span>,
                  the current bid plus one increment.
                </p>
                <div v-else class="space-y-2">
                  <label for="auto-bid-max" class="block text-sm text-ink-muted dark:text-zinc-400">
                    Your maximum (at least RM {{ formatMoney(minBidAmount) }}). We bid one increment at a time for you, up to it.
                  </label>
                  <div class="flex items-center h-12 rounded-xl border border-black/[0.10] dark:border-white/[0.12] focus-within:border-ink dark:focus-within:border-white px-4 gap-2">
                    <span class="text-sm font-semibold text-ink-muted dark:text-zinc-400">RM</span>
                    <input
                      id="auto-bid-max"
                      v-model.number="autoBidMax"
                      type="number"
                      inputmode="decimal"
                      :min="minBidAmount"
                      step="0.01"
                      :placeholder="(minBidAmount + 10).toFixed(2)"
                      class="flex-1 min-w-0 bg-transparent text-base text-ink dark:text-white placeholder:text-ink-soft dark:placeholder:text-zinc-500 outline-none tabular-nums"
                    />
                  </div>
                </div>

                <!-- Desktop button; on phones the fixed bar does this -->
                <button
                  type="button"
                  @click="bidMode === 'manual' ? handleQuickBid() : handleAutoBid()"
                  :disabled="bidding"
                  class="hidden lg:flex w-full items-center justify-center py-3 rounded-xl text-sm font-semibold bg-pokemon-red text-white transition-colors disabled:opacity-50"
                >
                  {{ bidButtonLabel }}
                </button>
              </template>

              <p v-if="bidError" role="alert" class="text-sm text-center text-red-600 dark:text-red-400">{{ bidError }}</p>
              <p v-if="bidSuccess" role="status" class="text-sm text-center text-emerald-600 dark:text-emerald-400">{{ bidSuccess }}</p>
            </template>

            <!-- Winner + settlement -->
            <div v-if="isEnded && bids.length > 0" class="surface rounded-xl px-4 py-4 text-center">
              <p class="text-xs text-ink-muted dark:text-zinc-400">Winner</p>
              <NuxtLink
                :to="`/profile/${bids[0].bidderUid}`"
                class="text-lg font-bold text-ink dark:text-white hover:underline"
              >
                @{{ bids[0].bidder }}
              </NuxtLink>
              <p class="text-sm text-ink-muted dark:text-zinc-400 tabular-nums">Final RM {{ formatMoney(bids[0].amount) }}</p>
              <!-- Settlement: the winner pays via FPX, same rail as the shop -->
              <div class="mt-3 pt-3 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
                <p v-if="settling" class="text-xs text-ink-muted dark:text-zinc-400">
                  Finalising the result…
                </p>
                <p v-else-if="settleError" class="text-xs text-red-600 dark:text-red-400">{{ settleError }}</p>

                <p v-else-if="auctionStatus === 'expired'" class="text-xs text-ink-muted dark:text-zinc-400">
                  The winner didn't pay in time, so this auction was voided.
                </p>

                <template v-else-if="settledOrderId">
                  <!-- Paid: the order takes it from here. -->
                  <template v-if="isWinner && winnerPaid">
                    <p class="text-xs font-medium text-emerald-700 dark:text-emerald-300">Paid. The seller is preparing your order.</p>
                    <NuxtLink
                      :to="`/orders/${settledOrderId}`"
                      class="w-full inline-flex items-center justify-center py-3 rounded-xl text-sm font-semibold border border-black/[0.10] dark:border-white/[0.12] text-ink dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                    >
                      View order
                    </NuxtLink>
                  </template>
                  <template v-else-if="isWinner">
                    <!-- Desktop button; on phones the fixed bar carries it, so
                         the deadline line keeps this card from looking empty. -->
                    <NuxtLink
                      :to="`/orders/${settledOrderId}`"
                      class="hidden lg:flex w-full items-center justify-center py-3 rounded-xl text-sm font-semibold bg-pokemon-red text-white hover:bg-pokemon-red-dark transition-colors"
                    >
                      Pay now (FPX)
                    </NuxtLink>
                    <p class="text-xs text-ink-muted dark:text-zinc-400">
                      <template v-if="paymentDueAt">Pay by {{ formatDue(paymentDueAt) }} to keep it.</template>
                      <template v-else>Pay within {{ AUCTION_PAYMENT_WINDOW_HOURS }} hours to keep it.</template>
                    </p>
                  </template>
                  <NuxtLink
                    v-else-if="isSeller"
                    :to="`/orders/${settledOrderId}`"
                    class="w-full inline-flex items-center justify-center py-3 rounded-xl text-sm font-semibold border border-black/[0.10] dark:border-white/[0.12] text-ink dark:text-white hover:bg-black/[0.04] dark:hover:bg-white/[0.06] transition-colors"
                  >
                    View order
                  </NuxtLink>
                  <p v-if="isSeller" class="text-xs text-ink-muted dark:text-zinc-400">
                    You'll be notified when the buyer pays. Funds are released after delivery.
                  </p>
                </template>
              </div>
            </div>

            <div
              v-if="isEnded && bids.length === 0"
              class="surface rounded-xl px-4 py-3 text-sm text-center text-ink-muted dark:text-zinc-400"
            >
              This auction ended with no bids.
              <NuxtLink to="/auctions" class="font-semibold text-ink dark:text-white underline underline-offset-2">See live auctions</NuxtLink>
            </div>
          </div>

          <!-- Seller strip, same as a shop listing. The chat icon stands in
               for the shop's Chat with seller button. -->
          <ListingSeller
            class="mt-6"
            :uid="auction.sellerUid"
            :handle="auction.seller"
            :chat-product-id="auction.id"
            chat-product-kind="auction"
          />

          <ListingDetails :rows="details" :description="auction.description" :defects="auction.defects">
          <!-- Bid history. An ended auction with no bids already says so in
               the box above, so it gets no empty "Be the first" list. -->
          <section v-if="!isEnded || bids.length > 0" class="mt-8">
            <h2 class="text-sm font-semibold text-ink dark:text-white">Bids ({{ bids.length }})</h2>
            <p v-if="bids.length === 0" class="mt-2 text-sm text-ink-muted dark:text-zinc-400">
              No bids yet. Be the first!
            </p>
            <ul v-else class="mt-2 max-h-72 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
              <li
                v-for="(bid, index) in bids"
                :key="bid.id"
                class="flex items-center justify-between gap-4 py-2"
              >
                <div class="min-w-0">
                  <p
                    class="text-sm font-medium truncate"
                    :class="index === 0 ? 'text-pokemon-red' : 'text-ink dark:text-white'"
                  >
                    {{ bid.bidder }}
                    <span v-if="bid.isAutoBid" class="text-xs font-normal text-ink-muted dark:text-zinc-400 ml-1">(auto)</span>
                  </p>
                  <p class="text-xs text-ink-muted dark:text-zinc-400">{{ formatTime(bid.timestamp) }}</p>
                </div>
                <p
                  class="shrink-0 text-sm font-semibold tabular-nums"
                  :class="index === 0 ? 'text-pokemon-red' : 'text-ink dark:text-white'"
                >
                  <span v-if="bid.triggeredAntiSnipe" title="Extended the clock" aria-label="Extended the clock" class="inline-flex align-[-2px] mr-0.5"><svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M9 2h6" /></svg></span>
                  RM {{ formatMoney(bid.amount) }}
                </p>
              </li>
            </ul>
          </section>

          </ListingDetails>

          <ReportListingButton
            listing-kind="auction"
            :listing-id="auction.id"
            :seller-uid="auction.sellerUid"
            :seller-name="auction.seller"
            :item-name="(auction.title || auction.cardName)"
          />
        </div>
      </div>

      <!-- Phone action bar: fixed where the bottom nav would be (the nav
           hides on product pages). Carries the bid, or Pay now for the
           winner. Not shown to the seller or once there's nothing to do. -->
      <!-- Teleported: the page's enter animation leaves a transform on an
           ancestor, which would pin a fixed bar to the content instead of
           the screen. -->
      <Teleport to="body">
        <div
          v-if="showActionBar"
          class="lg:hidden fixed inset-x-0 bottom-0 z-40 bg-white dark:bg-canvas-inverse border-t border-black/[0.06] dark:border-white/[0.08] px-4 pt-2.5 pb-[max(10px,env(safe-area-inset-bottom))]"
        >
          <!-- The page's own message may be scrolled away, so the bar repeats it. -->
          <p v-if="!isEnded && (bidError || bidSuccess)" class="mb-2 text-xs font-medium text-center" :class="bidError ? 'text-red-600 dark:text-red-400' : 'text-emerald-600 dark:text-emerald-400'">
            {{ bidError || bidSuccess }}
          </p>
          <div class="flex items-center gap-3">
            <div class="min-w-0 flex-1">
              <p class="text-xs text-ink-muted dark:text-zinc-400 truncate tabular-nums">
                {{ isEnded ? (winnerPaid ? "You won · paid" : "You won") : `Ends in ${timeLeft}` }}
              </p>
              <p class="tabular-price font-extrabold text-ink dark:text-white">
              RM {{ formatMoney(auction.currentPrice) }}
              <span class="ml-1 text-xs font-semibold text-ink-muted dark:text-zinc-400 tabular-nums">{{ bids.length }} {{ bids.length === 1 ? "bid" : "bids" }}</span>
            </p>
            </div>
            <NuxtLink
              v-if="isEnded && winnerPaid"
              :to="`/orders/${settledOrderId}`"
              class="h-12 px-5 shrink-0 inline-flex items-center justify-center rounded-xl text-sm font-semibold border border-black/[0.10] dark:border-white/[0.12] text-ink dark:text-white transition-transform duration-150 active:scale-[0.97]"
            >
              View order
            </NuxtLink>
            <NuxtLink
              v-else-if="isEnded"
              :to="`/orders/${settledOrderId}`"
              class="h-12 px-5 shrink-0 inline-flex items-center justify-center rounded-xl text-sm font-semibold bg-pokemon-red text-white transition-transform duration-150 active:scale-[0.97]"
            >
              Pay now (FPX)
            </NuxtLink>
            <button
              v-else-if="!user"
              type="button"
              @click="goToLogin"
              class="h-12 px-5 shrink-0 rounded-xl text-sm font-semibold bg-pokemon-red text-white transition-transform duration-150 active:scale-[0.97]"
            >
              Sign in to bid
            </button>
            <span
              v-else-if="isLeadingBidder"
              class="h-12 px-4 shrink-0 inline-flex items-center rounded-xl text-sm font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            >
              You're winning
            </span>
            <button
              v-else
              type="button"
              @click="bidMode === 'manual' ? handleQuickBid() : handleAutoBid()"
              :disabled="bidding"
              class="h-12 px-5 shrink-0 rounded-xl text-sm font-semibold bg-pokemon-red text-white transition-transform duration-150 active:scale-[0.97] disabled:opacity-50"
            >
              {{ bidButtonLabel }}
            </button>
          </div>
        </div>
      </Teleport>
    </template>

    <!-- First bid: what a bid commits you to, said once before it happens.
         A bottom sheet on phones, a floating card from sm up. -->
    <Teleport to="body">
      <Transition
        enter-active-class="transition-opacity duration-200 ease-out"
        enter-from-class="opacity-0"
        leave-active-class="transition-opacity duration-150 ease-out"
        leave-to-class="opacity-0"
      >
        <div v-if="bidIntroOpen" class="fixed inset-0 z-[70] bg-black/40" @click="bidIntroOpen = false" />
      </Transition>
      <Transition
        enter-active-class="transition-transform duration-[250ms] ease-[cubic-bezier(0.32,0.72,0,1)]"
        enter-from-class="translate-y-full"
        leave-active-class="transition-transform duration-200 ease-[cubic-bezier(0.32,0.72,0,1)]"
        leave-to-class="translate-y-full"
      >
        <div
          v-if="bidIntroOpen"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bid-intro-title"
          class="fixed inset-x-0 bottom-0 z-[71] surface rounded-t-3xl border-t border-black/[0.06] dark:border-white/[0.08] px-5 pt-3 pb-[max(20px,env(safe-area-inset-bottom))] sm:inset-x-auto sm:left-1/2 sm:bottom-6 sm:w-[420px] sm:-translate-x-1/2 sm:rounded-2xl sm:border"
        >
          <div class="mx-auto mb-4 h-1 w-10 rounded-full bg-black/10 dark:bg-white/15 sm:hidden" aria-hidden="true" />
          <h2 id="bid-intro-title" class="text-lg font-bold text-ink dark:text-white">Before your first bid</h2>
          <ul class="mt-3 space-y-2.5 text-body-sm leading-relaxed text-ink-muted dark:text-zinc-300">
            <li>A bid is a promise to buy at that price if you win.</li>
            <li>If you win, you have {{ AUCTION_PAYMENT_WINDOW_HOURS }} hours to pay. Not paying cancels the win and can get your bidding restricted.</li>
            <li>The seller's shipping fee is added to the winning price when you pay.</li>
          </ul>
          <button
            type="button"
            @click="confirmBidIntro"
            class="mt-5 w-full rounded-xl bg-pokemon-red py-3 text-sm font-bold text-white transition-opacity hover:opacity-90"
          >
            {{ pendingBidLabel }}
          </button>
          <button
            type="button"
            @click="bidIntroOpen = false"
            class="mt-2 w-full py-2 text-sm font-semibold text-ink-soft hover:text-ink dark:hover:text-white"
          >
            Not now
          </button>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<script setup lang="ts">
import { formatMoney, formatRM } from "~/shared/format-money";
import { listingDetailRows, listingSubtitle } from "~/shared/listing-details";
import { AUCTION_PAYMENT_WINDOW_HOURS } from "~/shared/auctions";
import { AGE_RESTRICTED_PATH, readyToBuy } from "~/shared/onboarding";
import { isMinorMember } from "~/shared/age";

const route = useRoute();
const auctionId = route.params.id as string;

const { auction, bids, loading, placeBid, setAutoBid } =
  useAuctionDetail(auctionId);

useHead(() => ({
  title: auction.value?.title
    ? `${auction.value.title} auction | TCGo Marketplace`
    : "Auction | TCGo Marketplace",
}));
const {user} = useAuth();
const { goToLogin } = useSignInGate();
const { profile: myProfile } = useMyProfile();

const allImages = computed(() => {
  if (!auction.value) return [];
  if (auction.value.imageUrls && auction.value.imageUrls.length > 0)
    return auction.value.imageUrls;
  return auction.value.imageUrl ? [auction.value.imageUrl] : [];
});

const isSeller = computed(
  () =>
    user.value && auction.value && auction.value.sellerUid === user.value.uid,
);

const isLeadingBidder = computed(() => {
  if (!user.value || !bids.value.length) return false;
  return bids.value[0].bidderUid === user.value.uid;
});

const isWinner = computed(() => isEnded.value && isLeadingBidder.value);

// ── Settlement ────────────────────────────────────────────────────────
// There's no scheduler, so the auction settles lazily: whoever opens an ended
// auction (seller or winner) triggers it. The route is idempotent, so a race
// between the two of them converges on one order.
const { authedFetch } = useAuthedFetch();
const settling = ref(false);
const settleError = ref("");
const settledOrderId = ref("");
const auctionStatus = computed(() => (auction.value as any)?.status ?? "active");
// The payment webhook marks the auction sold, so the winner stops being
// asked to pay for something they've paid for.
const winnerPaid = computed(() => auctionStatus.value === "sold");
const paymentDueAt = computed(() => Number((auction.value as any)?.paymentDueAt ?? 0));
const formatDue = (ts: number) =>
  new Date(ts).toLocaleString("en-MY", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });

const settle = async () => {
  if (settling.value || !user.value || !auction.value) return;
  // Only the two parties can settle; everyone else just sees the result.
  if (!isSeller.value && !isLeadingBidder.value) return;
  settling.value = true;
  settleError.value = "";
  try {
    const res = await authedFetch<{ orderId: string | null }>("/api/auctions/settle", {
      method: "POST",
      body: { auctionId },
    });
    if (res.orderId) settledOrderId.value = res.orderId;
  } catch (e: any) {
    settleError.value = e?.data?.message || e?.message || "Couldn't finalise this auction.";
  } finally {
    settling.value = false;
  }
};

// Declared above the watch below: an immediate watch reads it during setup,
// and reading a const before its declaration throws, which took the whole
// page down with a 500 on any direct link or refresh.
const isEnded = ref(false);

// Fires once the clock runs out (and on load for an already-ended auction).
watch(
  () => isEnded.value && bids.value.length > 0 && !!user.value,
  (ready) => {
    if (!ready) return;
    const existing = (auction.value as any)?.orderId;
    if (existing) {
      settledOrderId.value = existing;
      // Still call through so a lapsed payment window gets enforced.
    }
    void settle();
  },
  { immediate: true },
);

const antiSnipeActive = computed(
  () => auction.value && (auction.value as any).antiSnipeTriggered,
);

const BID_MODES = ["manual", "auto"] as const;
const bidMode = ref<(typeof BID_MODES)[number]>("manual");
const autoBidMax = ref<number | null>(null);
const bidding = ref(false);
const bidError = ref("");
const bidSuccess = ref("");

const minBidAmount = computed(() => {
  if (!auction.value) return 0;
  return auction.value.currentPrice + (auction.value.minIncrement || 1);
});

const timeLeft = ref("");
let timer: ReturnType<typeof setInterval>;

const updateTimer = () => {
  if (!auction.value) return;
  const diff = auction.value.endsAt - Date.now();
  if (diff <= 0) {
    isEnded.value = true;
    timeLeft.value = "Ended";
    clearInterval(timer);
    return;
  }
  const hours = Math.floor(diff / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  if (hours > 24) {
    const days = Math.floor(hours / 24);
    timeLeft.value = `${days}d ${hours % 24}h ${minutes}m`;
  } else {
    timeLeft.value = `${hours}h ${minutes}m ${seconds}s`;
  }
};

watch(auction, () => updateTimer(), { immediate: true });
onMounted(() => {
  timer = setInterval(updateTimer, 1000);
});
onUnmounted(() => {
  clearInterval(timer);
});

// Play notification sound when a new bid arrives
const prevBidCount = ref(0);

const playBidSound = () => {
  try {
    const ctx = new AudioContext();
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, ctx.currentTime);
    oscillator.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
    gain.gain.setValueAtTime(0.3, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    oscillator.start(ctx.currentTime);
    oscillator.stop(ctx.currentTime + 0.3);
  } catch {}
};

watch(
  bids,
  (newBids: any[]) => {
    if (prevBidCount.value > 0 && newBids.length > prevBidCount.value) {
      // Only play sound if the new bid is NOT from the current user
      const latestBid = newBids[0]; // bids are sorted by amount desc
      if (!user.value || latestBid.bidderUid !== user.value.uid) {
        playBidSound();
      }
    }
    prevBidCount.value = newBids.length;
  },
  { immediate: true },
);

// ── First bid ───────────────────────────────────────────────────────
//
// Two things are checked before the first bid instead of at sign-up:
// a delivery address (a win becomes an order that has to be quoted and
// shipped), and that the bidder has seen once what a bid commits them to.
// Seen is remembered on this device only — losing it shows the note again,
// which costs one tap.
const BID_INTRO_KEY = "tcgo:bid-intro-seen";
const bidIntroOpen = ref(false);
const pendingBidLabel = ref("");
let pendingBid: (() => Promise<void>) | null = null;

const bidIntroSeen = () => {
  try {
    return localStorage.getItem(BID_INTRO_KEY) === "1";
  } catch {
    return false;
  }
};

const beforeBid = (label: string, action: () => Promise<void>) => {
  // A bid is a promise to pay, so it needs a confirmed email and somewhere
  // to ship. Onboarding asks for whichever is missing and comes back here.
  // Under 18 can't make that promise at all (the server refuses it too).
  if (isMinorMember(myProfile.value)) {
    navigateTo(AGE_RESTRICTED_PATH);
    return;
  }
  if (!readyToBuy(myProfile.value, !!user.value?.emailVerified)) {
    navigateTo({ path: "/onboarding", query: { next: route.fullPath } });
    return;
  }
  if (bidIntroSeen()) {
    void action();
    return;
  }
  pendingBid = action;
  pendingBidLabel.value = label;
  bidIntroOpen.value = true;
};

const confirmBidIntro = () => {
  try {
    localStorage.setItem(BID_INTRO_KEY, "1");
  } catch {
    // Private mode: the note shows again next time, nothing worse.
  }
  bidIntroOpen.value = false;
  const action = pendingBid;
  pendingBid = null;
  if (action) void action();
};

const handleQuickBid = () =>
  beforeBid(`Place bid ${formatRM(minBidAmount.value)}`, placeQuickBid);

const placeQuickBid = async () => {
  bidError.value = "";
  bidSuccess.value = "";
  bidding.value = true;
  try {
    const amount = minBidAmount.value;
    const res = await placeBid(amount);
    // Someone's auto bid can answer straight away and stay on top.
    if (res.leading) bidSuccess.value = `Bid placed: ${formatRM(amount)}`;
    else bidError.value = `Bid placed, but another bidder's auto bid already covered it, so they're still on top at ${formatRM(res.currentPrice)}.`;
  } catch (e: any) {
    bidError.value = e.message || "Failed to place bid";
  } finally {
    bidding.value = false;
  }
};

const handleAutoBid = () => {
  bidError.value = "";
  bidSuccess.value = "";
  if (!autoBidMax.value || autoBidMax.value < minBidAmount.value) {
    bidError.value = `Max bid must be at least ${formatRM(minBidAmount.value)}`;
    return;
  }
  beforeBid(`Set auto bid up to ${formatRM(autoBidMax.value)}`, placeAutoBid);
};

const placeAutoBid = async () => {
  if (!autoBidMax.value) return;
  bidding.value = true;
  try {
    const max = autoBidMax.value;
    const res = await setAutoBid(max);
    if (res.leading) bidSuccess.value = `Auto bid set! Max: ${formatRM(max)}`;
    else bidError.value = `Another bidder's maximum is at least as high as yours, so they're still on top at ${formatRM(res.currentPrice)}. Try a higher maximum.`;
    autoBidMax.value = null;
  } catch (e: any) {
    bidError.value = e.message || "Failed to set auto bid";
  } finally {
    bidding.value = false;
  }
};

const formatTime = (timestamp: number) => new Date(timestamp).toLocaleString();

const goBackToAuctions = useGoBack("/auctions");

const bidButtonLabel = computed(() => {
  if (bidding.value) return bidMode.value === "manual" ? "Placing bid…" : "Setting auto bid…";
  return bidMode.value === "manual"
    ? `Bid ${formatRM(minBidAmount.value)}`
    : "Set auto bid";
});

// Phone bar: bidders (or signed-out visitors) while it runs, and the winner
// once there's an order to pay. The seller manages theirs from the page.
const showActionBar = computed(() => {
  if (!auction.value) return false;
  // A voided result has nothing left to pay.
  if (isEnded.value) {
    return !!(isWinner.value && settledOrderId.value) && auctionStatus.value !== "expired";
  }
  return !isSeller.value;
});

// "Set · number" under the title and the spec table, shared with shop
// listings (shared/listing-details.ts), plus the auction's own rows.
const subtitle = computed(() => (auction.value ? listingSubtitle(auction.value) : ""));
const details = computed(() => {
  const a = auction.value;
  if (!a) return [];
  const rows = listingDetailRows(a);
  if (a.cardName && a.cardName !== a.title) rows.unshift({ label: "Card", value: a.cardName });
  if (a.isPrivate) rows.push({ label: "Access", value: "Private auction" });
  rows.push({ label: "Starting price", value: formatRM(a.startingPrice) });
  return rows;
});

// Share button, as on a shop listing.
const { origin } = useRequestURL();
const copied = ref(false);
const handleShare = async () => {
  if (!auction.value) return;
  const url = `${origin}/auctions/${auctionId}`;
  if (navigator.share) {
    try {
      await navigator.share({ title: auction.value.title, text: auction.value.cardSet || "", url });
    } catch {}
  } else {
    await navigator.clipboard.writeText(url);
    copied.value = true;
    setTimeout(() => (copied.value = false), 2000);
  }
};

</script>
