import { initializeApp } from "firebase/app";
import { getAuth, onAuthStateChanged, signInAnonymously } from "firebase/auth";
import { initializeFirestore, persistentLocalCache } from "firebase/firestore";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export const firebaseActif = Boolean(config.apiKey && config.projectId);

export const app = firebaseActif ? initializeApp(config) : null;
// Cache local persistant : l'app continue de fonctionner sans réseau sur la route.
export const db = app ? initializeFirestore(app, { localCache: persistentLocalCache() }) : null;
export const auth = app ? getAuth(app) : null;

export function connexion(): Promise<{ uid: string | null; erreur?: string }> {
  if (!auth) return Promise.resolve({ uid: null, erreur: "non-configure" });
  return new Promise((resolve) => {
    const stop = onAuthStateChanged(auth, (u) => {
      if (u) {
        stop();
        resolve({ uid: u.uid });
      }
    });
    signInAnonymously(auth).catch((e: { code?: string }) => {
      stop();
      resolve({ uid: null, erreur: e?.code ?? "auth/inconnue" });
    });
  });
}
