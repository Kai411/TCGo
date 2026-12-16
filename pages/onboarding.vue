<template>
  <div class="min-h-screen bg-canvas dark:bg-canvas-inverse text-ink dark:text-zinc-100 px-4 py-10">
    <div class="mx-auto w-full max-w-md">
      <NuxtLink to="/" class="mx-auto mb-7 flex items-center justify-center h-14" aria-label="TCGo home">
        <img src="~/assets/images/tcgo_sprites.png" alt="TCGo" class="h-full w-[96px] object-cover block dark:hidden" />
        <img src="/tcgo_sprites_white.png" alt="TCGo" class="h-full w-[96px] object-cover hidden dark:block" />
      </NuxtLink>

      <!-- Progress. Few enough steps to show all of them, which is better
           than "step 2 of 3" — someone can see what's still coming and decide
           to finish now rather than being surprised twice. -->
      <ol class="mb-7 space-y-1">
        <li
          v-for="(s, i) in shownSteps"
          :key="s.id"
          class="flex items-start gap-3 rounded-xl px-3 py-2.5 transition-colors"
          :class="s.id === state.current ? 'bg-white dark:bg-white/[0.05] shadow-sm' : ''"
        >
          <span
            class="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-micro font-bold"
            :class="
              isDone(s.id)
                ? 'bg-emerald-500 text-white'
                : s.id === state.current
                  ? 'bg-pokemon-red text-white'
                  : 'bg-black/[0.07] dark:bg-white/[0.10] text-ink-soft'
            "
          >
            <svg v-if="isDone(s.id)" class="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            <template v-else>{{ i + 1 }}</template>
          </span>
          <div class="min-w-0">
            <p
              class="text-label font-semibold leading-tight"
              :class="isDone(s.id) ? 'text-ink-soft dark:text-zinc-500 line-through' : 'text-ink dark:text-white'"
            >
              {{ s.title }}
            </p>
            <p v-if="s.id === state.current" class="mt-0.5 text-caption text-ink-muted dark:text-zinc-400">
              {{ s.blurb }}
            </p>
          </div>
        </li>
      </ol>

      <div class="panel surface rounded-2xl p-6">
        <!-- ── PDPA consent ─────────────────────────────────────────── -->
        <!-- Google sign-ups, members who joined before this step, and
             everyone again whenever LEGAL_VERSION changes. A short summary
             with the full policy one tap away: the tick is consent to the
             policy, so the policy has to be what it links to. -->
        <template v-if="state.current === 'consent'">
          <h1 class="text-2xl font-bold text-ink dark:text-white">
            {{ policyUpdated ? "We've updated our policies" : "Your personal data" }}
          </h1>
          <p class="mt-1.5 text-label text-ink-muted dark:text-zinc-400">
            {{
              policyUpdated
                ? "Please read the current Privacy Policy and give your consent again to keep using your account."
                : "Before you use TCGo, we need your consent to handle your personal data."
            }}
          </p>

          <ul class="mt-4 space-y-2 text-label leading-relaxed text-ink-muted dark:text-zinc-400">
            <li class="flex gap-2">
              <span class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-pokemon-red" />
              <span><span class="font-semibold text-ink dark:text-white">What:</span> your account details, delivery address and phone, orders, messages, and for sellers, identity and bank details.</span>
            </li>
            <li class="flex gap-2">
              <span class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-pokemon-red" />
              <span><span class="font-semibold text-ink dark:text-white">Why:</span> to run your account and orders, pay sellers, keep the marketplace safe and meet legal duties.</span>
            </li>
            <li class="flex gap-2">
              <span class="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-pokemon-red" />
              <span><span class="font-semibold text-ink dark:text-white">Who sees it:</span> the member you trade with, and service providers such as payment, courier and hosting companies. We never sell it.</span>
            </li>
          </ul>

          <label class="mt-5 flex items-start gap-2.5 rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-black/[0.02] dark:bg-white/[0.03] p-3 text-label leading-relaxed text-ink dark:text-zinc-200">
            <input v-model="consentTicked" type="checkbox" class="mt-0.5 h-4 w-4 shrink-0 accent-pokemon-red" />
            <span>
              I consent to TCGo collecting, using and sharing my personal data as described in the
              <NuxtLink to="/privacy-policy" target="_blank" class="font-semibold text-pokemon-red hover:underline">Privacy Policy</NuxtLink>.
            </span>
          </label>
          <p class="mt-2 text-caption text-ink-soft dark:text-zinc-500">
            You can withdraw consent at any time by contacting us, as the policy explains.
          </p>

          <p v-if="error" class="mt-3 text-label text-rose-600 dark:text-rose-400">{{ error }}</p>
          <button :disabled="busy || !consentTicked" @click="giveConsent" class="btn-primary mt-5">
            <span v-if="busy" class="spinner" />Agree and continue
          </button>
        </template>

        <!-- ── Age ──────────────────────────────────────────────────── -->
        <!-- Day, month and year as three fields rather than a date picker:
             a calendar opens on this month and makes someone born in 1990
             page back decades, and browser autofill fills bday-* fields in
             one tap. Only the answer (18 or over, or not) is kept. -->
        <template v-else-if="state.current === 'age'">
          <h1 class="text-2xl font-bold text-ink dark:text-white">When were you born?</h1>
          <p class="mt-1.5 text-label text-ink-muted dark:text-zinc-400">
            You need to be {{ MINIMUM_AGE }} or over to buy, bid or sell on TCGo. We keep only
            whether you are, not the date.
          </p>

          <fieldset class="mt-5">
            <legend class="sr-only">Date of birth</legend>
            <div class="grid grid-cols-[4.5rem_1fr_5.5rem] gap-3">
              <label class="block">
                <span class="lbl">Day</span>
                <input
                  v-model="dob.day"
                  inputmode="numeric"
                  autocomplete="bday-day"
                  maxlength="2"
                  placeholder="DD"
                  class="field tabular-nums"
                />
              </label>
              <label class="block">
                <span class="lbl">Month</span>
                <select v-model="dob.month" autocomplete="bday-month" class="field">
                  <option value="" disabled>Month</option>
                  <option v-for="(m, i) in MONTHS" :key="m" :value="String(i + 1)">{{ m }}</option>
                </select>
              </label>
              <label class="block">
                <span class="lbl">Year</span>
                <input
                  v-model="dob.year"
                  inputmode="numeric"
                  autocomplete="bday-year"
                  maxlength="4"
                  placeholder="YYYY"
                  class="field tabular-nums"
                />
              </label>
            </div>
          </fieldset>
          <p class="mt-2 text-caption text-ink-soft dark:text-zinc-500">
            Check it before you continue. It can't be changed here afterwards.
          </p>

          <p v-if="error" class="mt-3 text-label text-rose-600 dark:text-rose-400">{{ error }}</p>
          <button :disabled="busy || !dobComplete" @click="saveAge" class="btn-primary mt-5">
            <span v-if="busy" class="spinner" />Continue
          </button>
        </template>

        <!-- ── Email ────────────────────────────────────────────────── -->
        <template v-else-if="state.current === 'email'">
          <h1 class="text-2xl font-bold text-ink dark:text-white">Confirm your email</h1>
          <p class="mt-1.5 text-label text-ink-muted dark:text-zinc-400">
            We sent a 6-digit code to <span class="font-semibold text-ink dark:text-white">{{ email }}</span>.
          </p>

          <input
            v-model="code"
            inputmode="numeric"
            autocomplete="one-time-code"
            maxlength="6"
            placeholder="000000"
            class="field mt-5 text-center text-2xl font-mono tracking-[0.4em]"
          />
          <p v-if="error" class="mt-3 text-label text-rose-600 dark:text-rose-400">{{ error }}</p>
          <p v-if="notice" class="mt-3 text-label text-emerald-600 dark:text-emerald-400">{{ notice }}</p>

          <button :disabled="busy || code.length < 6" @click="submitCode" class="btn-primary mt-5">
            <span v-if="busy" class="spinner" />Confirm email
          </button>
          <button :disabled="busy || cooldown > 0" @click="resend" class="mt-3 w-full text-label font-semibold text-pokemon-red hover:underline disabled:text-ink-soft disabled:no-underline">
            {{ cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code" }}
          </button>
        </template>

        <!-- ── Delivery address ─────────────────────────────────────── -->
        <template v-else-if="state.current === 'address'">
          <h1 class="text-2xl font-bold text-ink dark:text-white">Where should orders go?</h1>
          <p class="mt-1.5 text-label text-ink-muted dark:text-zinc-400">
            Shipping is quoted from this address. You can change it per order.
          </p>

          <div class="mt-5 space-y-3">
            <!-- One column on phones: side by side at 360px left the phone
                 number about ten digits wide. -->
            <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label class="block">
                <span class="lbl">Full name</span>
                <input v-model="addr.deliveryName" autocomplete="name" class="field" :class="missingClass('deliveryName')" />
              </label>
              <label class="block">
                <span class="lbl">Phone</span>
                <input v-model="addr.deliveryPhone" type="tel" inputmode="tel" autocomplete="tel" placeholder="01x-xxx xxxx" class="field" :class="missingClass('deliveryPhone')" />
              </label>
            </div>
            <label class="block">
              <span class="lbl">Address</span>
              <input v-model="addr.deliveryAddress1" autocomplete="address-line1" class="field" :class="missingClass('deliveryAddress1')" />
            </label>
            <label class="block">
              <span class="lbl">Unit, floor <span class="font-normal text-ink-soft">— optional</span></span>
              <input v-model="addr.deliveryAddress2" autocomplete="address-line2" class="field" />
            </label>
            <div class="grid grid-cols-3 gap-3">
              <label class="block">
                <span class="lbl">Postcode</span>
                <input v-model="addr.deliveryPostcode" inputmode="numeric" maxlength="5" autocomplete="postal-code" class="field" :class="missingClass('deliveryPostcode')" />
              </label>
              <label class="block col-span-2">
                <span class="lbl">City</span>
                <input v-model="addr.deliveryCity" autocomplete="address-level2" class="field" :class="missingClass('deliveryCity')" />
              </label>
            </div>
            <label class="block">
              <span class="lbl">State</span>
              <select v-model="addr.deliveryState" autocomplete="address-level1" class="field" :class="missingClass('deliveryState')">
                <option value="" disabled>Choose a state</option>
                <option v-for="s in MY_STATES" :key="s.code" :value="s.code">{{ s.name }}</option>
              </select>
            </label>
          </div>

          <p v-if="error" class="mt-3 text-label text-rose-600 dark:text-rose-400">{{ error }}</p>
          <button :disabled="busy" @click="saveAddress" class="btn-primary mt-5">
            <span v-if="busy" class="spinner" />Save and continue
          </button>
        </template>

        <!-- ── Done ─────────────────────────────────────────────────── -->
        <template v-else>
          <div class="text-center py-4">
            <div class="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500 text-white">
              <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <h1 class="text-2xl font-bold text-ink dark:text-white">You're ready to buy</h1>
            <p class="mt-1.5 text-label text-ink-muted dark:text-zinc-400">
              Taking you back to where you were.
            </p>
            <button @click="finish" class="btn-primary mt-5">Continue</button>
          </div>
        </template>
      </div>

      <!-- Only steps that don't block browsing are left (the email code and
           the address), so stepping back out is allowed. -->
      <button
        v-if="!state.complete && !state.blocking"
        @click="finish"
        class="mx-auto mt-6 block text-label font-semibold text-ink-muted dark:text-zinc-400 hover:underline"
      >
        Not now
      </button>
      <button @click="signOutAndLeave" class="mx-auto mt-6 block text-caption text-ink-soft dark:text-zinc-500 hover:underline">
        Sign out
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from "vue";
import { MY_STATES, stateForPostcode } from "~/shared/my-states";
import { newAddressId } from "~/shared/addresses";
import { MINIMUM_AGE, parseBirthDate } from "~/shared/age";
import {
  AGE_RESTRICTED_PATH,
  ONBOARDING_STEPS,
  needsConfirmedEmail,
  onboardingState,
  stepsNeededFor,
  type OnboardingStepId,
} from "~/shared/onboarding";

// No layout: the marketplace nav would offer destinations this page exists to
// keep people out of.
definePageMeta({ layout: false });
useHead({ title: "Finish setting up | TCGo" });

const RESEND_COOLDOWN_S = 30;

const { user, requestCode, confirmEmail, signOut } = useAuth();
const { profile, saveAddresses, loading: loadingProfile } = useMyProfile();
const { recordConsent } = useConsent();
const { authedFetch } = useAuthedFetch();
const route = useRoute();

const busy = ref(false);
const error = ref("");
const notice = ref("");
const code = ref("");

const email = computed(() => user.value?.email ?? "");

// Only what the page they came from needs: confirming the email to send a
// message shouldn't then ask for a delivery address.
const state = computed(() =>
  onboardingState(
    profile.value,
    !!user.value?.emailVerified,
    stepsNeededFor(route.query.next as string | undefined),
  ),
);
const isDone = (id: OnboardingStepId) => !state.value.remaining.includes(id);
const shownSteps = computed(() => {
  const ids = stepsNeededFor(route.query.next as string | undefined);
  return ONBOARDING_STEPS.filter((s) => ids.includes(s.id));
});

// Seeded from whatever's already saved, so someone who filled half of this in
// and came back doesn't retype it.
const addr = reactive({
  deliveryName: "",
  deliveryPhone: "",
  deliveryAddress1: "",
  deliveryAddress2: "",
  deliveryPostcode: "",
  deliveryCity: "",
  deliveryState: "",
});
watch(
  profile,
  (p) => {
    if (!p) return;
    for (const k of Object.keys(addr) as (keyof typeof addr)[]) {
      if (!addr[k] && p[k]) addr[k] = String(p[k]);
    }
    if (!addr.deliveryName && user.value?.displayName) {
      addr.deliveryName = user.value.displayName;
    }
  },
  { immediate: true },
);

// ── Email step ────────────────────────────────────────────────────────
const cooldown = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;
const startCooldown = () => {
  cooldown.value = RESEND_COOLDOWN_S;
  if (timer) clearInterval(timer);
  timer = setInterval(() => {
    cooldown.value -= 1;
    if (cooldown.value <= 0 && timer) clearInterval(timer);
  }, 1000);
};
onUnmounted(() => timer && clearInterval(timer));

watch(code, (v) => {
  const digits = v.replace(/\D/g, "").slice(0, 6);
  if (digits !== v) code.value = digits;
  // The sixth digit is the submit: no reaching past the keyboard for a button.
  else if (digits.length === 6) submitCode();
});

const run = async (fn: () => Promise<void>) => {
  if (busy.value) return;
  error.value = "";
  notice.value = "";
  busy.value = true;
  try {
    await fn();
  } catch (e: any) {
    error.value = e?.data?.message || authMessage(e);
  } finally {
    busy.value = false;
  }
};

const submitCode = () =>
  run(async () => {
    await confirmEmail(email.value, code.value);
    code.value = "";
  });

const resend = () =>
  run(async () => {
    const res = await requestCode(email.value, "verify_email");
    notice.value = res.message;
    startCooldown();
  });

// ── Consent step ──────────────────────────────────────────────────────
const consentTicked = ref(false);
// Consented once before, to an older wording: say what changed rather than
// greeting a long-standing member as if they were new.
const policyUpdated = computed(
  () => !!(profile.value as { consentVersion?: string } | null)?.consentVersion,
);

const giveConsent = () =>
  run(async () => {
    try {
      await recordConsent("prompt");
    } catch {
      throw new Error("Couldn't save your consent. Check your connection and try again.");
    }
    consentTicked.value = false;
  });

// ── Age step ──────────────────────────────────────────────────────────
const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const dob = reactive({ day: "", month: "", year: "" });
watch(
  () => [dob.day, dob.year],
  ([d, y]) => {
    const dd = d.replace(/\D/g, "").slice(0, 2);
    const yy = y.replace(/\D/g, "").slice(0, 4);
    if (dd !== d) dob.day = dd;
    if (yy !== y) dob.year = yy;
  },
);
const dobIso = computed(() =>
  dob.day && dob.month && dob.year.length === 4
    ? `${dob.year}-${dob.month.padStart(2, "0")}-${dob.day.padStart(2, "0")}`
    : "",
);
const dobComplete = computed(() => !!dobIso.value);

const saveAge = () =>
  run(async () => {
    if (!parseBirthDate(dobIso.value)) {
      error.value = "That date doesn't look right. Check the day, month and year.";
      return;
    }
    const res = await authedFetch<{ ok: true; adult: boolean }>("/api/account/age", {
      method: "POST",
      body: { dateOfBirth: dobIso.value },
    });
    // Under 18: the rest of setup only leads to things they can't do.
    if (!res.adult) await navigateTo(AGE_RESTRICTED_PATH);
  });

// ── Address step ──────────────────────────────────────────────────────

// A full postcode fills an empty State. Only empty: a choice the member made
// is never overwritten, since a few border postcodes are shared.
watch(
  () => addr.deliveryPostcode,
  (pc) => {
    const code = stateForPostcode(pc);
    if (code && !addr.deliveryState) addr.deliveryState = code;
  },
);

const REQUIRED = [
  "deliveryName",
  "deliveryPhone",
  "deliveryAddress1",
  "deliveryPostcode",
  "deliveryCity",
  "deliveryState",
] as const;
const triedSave = ref(false);
const missingClass = (k: (typeof REQUIRED)[number]) =>
  triedSave.value && !addr[k].trim() ? "!border-rose-500 dark:!border-rose-400" : "";

const saveAddress = () =>
  run(async () => {
    triedSave.value = true;
    if (REQUIRED.some((k) => !addr[k].trim())) {
      error.value = "Fill in the fields marked in red. Only the unit line is optional.";
      return;
    }
    // Written as the first card in the address book, which marks it default
    // and mirrors it into the flat delivery* fields the cart reads. Writing
    // those fields directly here would create an address the settings page
    // cannot see or edit.
    await saveAddresses([
      {
        id: newAddressId(),
        label: "Home",
        name: addr.deliveryName.trim(),
        phone: addr.deliveryPhone.trim(),
        line1: addr.deliveryAddress1.trim(),
        line2: addr.deliveryAddress2.trim(),
        postcode: addr.deliveryPostcode.trim(),
        city: addr.deliveryCity.trim(),
        state: addr.deliveryState,
        isDefault: true,
      },
    ]);
  });

// ── Exit ──────────────────────────────────────────────────────────────
// "Not now" can't return someone to a page that needs the step they skipped,
// or the gate would send them straight back here.
const finish = () => {
  const next = (route.query.next as string) || "/";
  const blockedByEmail = !user.value?.emailVerified && needsConfirmedEmail(next.split(/[?#]/)[0]);
  return navigateTo(blockedByEmail ? "/" : next);
};

const signOutAndLeave = async () => {
  await signOut();
  await navigateTo("/login");
};

// The middleware turns finished accounts away from this page — but it bails
// out while the profile is still loading, and Nuxt does not re-run middleware
// when that data later arrives. So the page checks for itself.
//
// The distinction that matters is whether they SAW an unfinished step:
//
//   arrived already done  → leave at once, no screen, no flash
//   finished it just now  → show "You're all set", then go
//
// Without that, signing in showed a celebration for work done days ago.
const sawIncomplete = ref(false);

watch(
  () => [loadingProfile.value, state.value.complete] as const,
  ([stillLoading, done]) => {
    if (stillLoading) return;
    if (!done) {
      sawIncomplete.value = true;
      return;
    }
    if (sawIncomplete.value) setTimeout(finish, 900);
    else finish();
  },
  { immediate: true },
);
</script>

<style scoped>
.lbl {
  @apply mb-1.5 block text-xs font-semibold text-ink-muted dark:text-zinc-400;
}
.field {
  @apply w-full rounded-xl border border-black/[0.10] dark:border-white/[0.12]
         bg-white dark:bg-white/[0.04] px-3.5 py-2.5 text-body-ui text-ink dark:text-white
         placeholder:text-ink-soft outline-none transition-colors
         focus:border-pokemon-red focus:ring-2 focus:ring-pokemon-red/20;
}
.btn-primary {
  @apply w-full inline-flex items-center justify-center gap-2 rounded-xl bg-pokemon-red
         px-4 py-2.5 text-sm font-bold text-white transition-opacity
         hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed;
}
.spinner {
  @apply h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white;
}
</style>
