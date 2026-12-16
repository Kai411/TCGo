import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import type { Database } from "firebase/database";
import { getFirestore, type Firestore } from "firebase/firestore";

let app: FirebaseApp | undefined;
let firestore: Firestore | undefined;

export const useFirebase = () => {
  const config = useRuntimeConfig();

  if (!getApps().length) {
    app = initializeApp({
      apiKey: config.public.firebaseApiKey,
      authDomain: config.public.firebaseAuthDomain,
      databaseURL: config.public.firebaseDatabaseURL,
      projectId: config.public.firebaseProjectId,
      storageBucket: config.public.firebaseStorageBucket,
      messagingSenderId: config.public.firebaseMessagingSenderId,
      appId: config.public.firebaseAppId,
    });
  } else {
    app = getApps()[0];
  }

  if (!firestore) {
    firestore = getFirestore(app);
  }

  return { app, firestore };
};

// Realtime Database (live auction prices and bids) is only needed by the
// auction screens, so its SDK is loaded on demand instead of sitting in the
// main script every page downloads. Call it from code that needs RTDB; the
// module and the Database instance are shared after the first call.
type RealtimeDb = typeof import("firebase/database") & { db: Database };
let rtdb: Promise<RealtimeDb> | undefined;

export const loadRealtimeDb = (): Promise<RealtimeDb> => {
  if (!rtdb) {
    const { app } = useFirebase();
    rtdb = import("firebase/database").then((m) => ({ ...m, db: m.getDatabase(app) }));
    // A failed chunk load (offline, new deploy) must not stick: retry next call.
    rtdb.catch(() => { rtdb = undefined; });
  }
  return rtdb;
};
