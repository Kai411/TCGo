// What the seller strip on listing and auction pages needs: avatar, the
// verified tick and the legally required disclosure (shared/seller-disclosure.ts).
// Cached per seller so a page that shows the strip twice (phone and desktop
// positions) fetches once.

import type { SellerDisclosure } from "~/shared/seller-disclosure";

export interface SellerSummary {
  photoURL: string;
  kycVerified: boolean;
  disclosure: SellerDisclosure | null;
}

const cache = new Map<string, Ref<SellerSummary>>();

export const useSellerSummary = (uid: Ref<string | null | undefined>) => {
  const { firestore } = useFirebase();
  const empty = (): SellerSummary => ({ photoURL: "", kycVerified: false, disclosure: null });

  const load = (id: string): Ref<SellerSummary> => {
    const hit = cache.get(id);
    if (hit) return hit;
    const s = ref<SellerSummary>(empty());
    cache.set(id, s);
    if (import.meta.client) {
      // users/{uid} is readable only when signed in; the disclosure is public.
      import("firebase/firestore")
        .then(({ doc, getDoc }) => getDoc(doc(firestore!, "users", id)))
        .then((snap) => {
          if (!snap.exists()) return;
          const d = snap.data();
          s.value = { ...s.value, photoURL: (d.photoURL || "") as string, kycVerified: d.kycStatus === "verified" };
        })
        .catch(() => {});
      $fetch<SellerDisclosure | null>(`/api/sellers/${id}/disclosure`)
        .then((d) => (s.value = { ...s.value, disclosure: d }))
        .catch(() => {});
    }
    return s;
  };

  return computed<SellerSummary>(() => (uid.value ? load(uid.value).value : empty()));
};
