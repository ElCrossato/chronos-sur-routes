/**
 * Synchronisation Firestore.
 * Structure : chronos_bureaux/{BUREAU}  (doc : parametres)
 *             chronos_bureaux/{BUREAU}/arteres/{id}
 *             chronos_bureaux/{BUREAU}/arteresRuns/{id}
 *             chronos_bureaux/{BUREAU}/rtas/{id}
 *             chronos_bureaux/{BUREAU}/rtaRuns/{id}   (trace : [{lat,lng}])
 * Le chrono en cours (session) reste local à l'appareil.
 * Tous les bureaux trouvés dans Firebase sont ajoutés à la liste des bureaux de l'appareil,
 * pour retrouver les anciens chronos d'un autre bureau. Seul le bureau actif est synchronisé en continu.
 */
import { collection, deleteDoc, doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { connexion, db, firebaseActif } from "./firebase";
import { codeBureau, useChronos, type Donnees, type Parametres, type RtaRun } from "./chronos";

/* ---------- État de la synchro (affiché en bas de l'écran) ---------- */

export type EtatSync = "non-configure" | "connexion" | "auth-refusee" | "ok" | "envoi" | "erreur";

interface SyncStore {
  etat: EtatSync;
  detail: string;
  derniere: number | null;
  enLigne: boolean;
}

export const useSync = create<SyncStore>(() => ({
  etat: firebaseActif ? "connexion" : "non-configure",
  detail: "",
  derniere: null,
  enLigne: typeof navigator === "undefined" ? true : navigator.onLine,
}));

if (typeof window !== "undefined") {
  window.addEventListener("online", () => useSync.setState({ enLigne: true }));
  window.addEventListener("offline", () => useSync.setState({ enLigne: false }));
}

const codeErreur = (e: unknown) => (e && typeof e === "object" && "code" in e ? String((e as { code: unknown }).code) : String(e));

function signalerErreur(e: unknown) {
  useSync.setState({ etat: "erreur", detail: codeErreur(e) });
}

function signalerOk() {
  useSync.setState({ etat: "ok", detail: "", derniere: Date.now() });
}

type Coll = "arteres" | "arteresRuns" | "rtas" | "rtaRuns";
const COLLS: Coll[] = ["arteres", "arteresRuns", "rtas", "rtaRuns"];

let distant = false;
let bureauCourant = "";
let actifCourant = "";
let ecoutes: Unsubscribe[] = [];

const versFs = (c: Coll, r: { id: string }) =>
  c === "rtaRuns" ? { ...r, trace: (r as RtaRun).trace.map(([lat, lng]) => ({ lat, lng })) } : r;

function depuisFs(c: Coll, data: Record<string, unknown>) {
  if (c === "rtaRuns") {
    const t = (data.trace as { lat: number; lng: number }[] | undefined) ?? [];
    return { ...data, trace: t.map((p) => [p.lat, p.lng]) };
  }
  return data;
}

const idBureau = codeBureau;

function ecouter(bureau: string) {
  ecoutes.forEach((u) => u());
  ecoutes = [];
  if (!db) return;
  const base = doc(db, "chronos_bureaux", idBureau(bureau));
  for (const c of COLLS) {
    ecoutes.push(
      onSnapshot(
        collection(base, c),
        (snap) => {
          const rows = snap.docs.map((d) => depuisFs(c, d.data()));
          distant = true;
          useChronos.getState().maj((dd) => ({ ...dd, [c]: rows }) as Donnees);
          distant = false;
          if (!snap.metadata.fromCache) signalerOk();
        },
        signalerErreur,
      ),
    );
  }
}

async function pousser(prev: Donnees, next: Donnees) {
  if (!db) return;
  const base = doc(db, "chronos_bureaux", idBureau(next.parametres.bureau));
  if (JSON.stringify(prev.parametres) !== JSON.stringify(next.parametres)) {
    await setDoc(base, { parametres: next.parametres }, { merge: true });
  }
  for (const c of COLLS) {
    const avant = new Map((prev[c] as { id: string }[]).map((r) => [r.id, JSON.stringify(r)]));
    const apres = new Map((next[c] as { id: string }[]).map((r) => [r.id, r]));
    for (const [id, r] of apres) {
      if (avant.get(id) !== JSON.stringify(r)) await setDoc(doc(base, c, id), versFs(c, r));
    }
    for (const id of avant.keys()) {
      if (!apres.has(id)) await deleteDoc(doc(base, c, id));
    }
  }
}

const vide = (d: Donnees) =>
  ({ ...d, arteres: [], arteresRuns: [], rtas: [], rtaRuns: [], parametres: { ...d.parametres, bureau: "" } }) as Donnees;

/** Envoie les données locales du bureau actif puis écoute ses changements dans Firebase. */
async function brancherBureauActif() {
  const etat = useChronos.getState();
  bureauCourant = etat.parametres.bureau;
  actifCourant = etat.actifId;
  if (bureauCourant.trim()) await pousser(vide(etat), etat).catch(signalerErreur);
  if (useChronos.getState().actifId === actifCourant) ecouter(bureauCourant);
}

/** Liste des bureaux déjà enregistrés dans Firebase (par n'importe quel appareil). */
function ecouterListeBureaux() {
  if (!db) return;
  onSnapshot(collection(db, "chronos_bureaux"), { next: (snap) => {
    const liste: Parametres[] = [];
    for (const d of snap.docs) {
      const p = d.data().parametres as Partial<Parametres> | undefined;
      if (p && typeof p.bureau === "string" && p.bureau.trim()) {
        liste.push({ bureau: p.bureau, depot: p.depot ?? "", ville: p.ville ?? "", agent1: p.agent1 ?? "", agent2: p.agent2 ?? "" });
      }
    }
    if (liste.length) useChronos.getState().importerBureaux(liste);
    if (!snap.metadata.fromCache) signalerOk();
  }, error: signalerErreur });
}

export async function demarrerSync() {
  if (!db) {
    useSync.setState({ etat: "non-configure" });
    return;
  }
  const { uid, erreur } = await connexion();
  if (!uid) {
    useSync.setState({ etat: "auth-refusee", detail: erreur ?? "" });
    return;
  }
  await brancherBureauActif();
  ecouterListeBureaux();
  useChronos.subscribe((s, p) => {
    if (s.actifId !== actifCourant || s.parametres.bureau !== bureauCourant) {
      // Changement de bureau (ou de code de bureau) : on rebranche la synchro.
      brancherBureauActif().catch(signalerErreur);
      return;
    }
    if (distant) return;
    if (s.actifId !== p.actifId) return;
    useSync.setState({ etat: "envoi" });
    pousser(p, s).then(signalerOk, signalerErreur);
  });
}
