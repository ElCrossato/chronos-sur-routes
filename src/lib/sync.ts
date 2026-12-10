/**
 * Synchronisation Firestore.
 * Structure : chronos_bureaux/{BUREAU}  (doc : parametres)
 *             chronos_bureaux/{BUREAU}/arteres/{id}
 *             chronos_bureaux/{BUREAU}/arteresRuns/{id}
 *             chronos_bureaux/{BUREAU}/rtas/{id}
 *             chronos_bureaux/{BUREAU}/rtaRuns/{id}   (trace : [{lat,lng}])
 * Le chrono en cours (session) reste local à l'appareil.
 */
import { collection, deleteDoc, doc, onSnapshot, setDoc, type Unsubscribe } from "firebase/firestore";
import { connexion, db } from "./firebase";
import { useChronos, type Donnees, type RtaRun } from "./chronos";

type Coll = "arteres" | "arteresRuns" | "rtas" | "rtaRuns";
const COLLS: Coll[] = ["arteres", "arteresRuns", "rtas", "rtaRuns"];

let distant = false;
let bureauCourant = "";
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

const idBureau = (b: string) => b.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_") || "SANS_BUREAU";

function ecouter(bureau: string) {
  ecoutes.forEach((u) => u());
  ecoutes = [];
  if (!db) return;
  const base = doc(db, "chronos_bureaux", idBureau(bureau));
  for (const c of COLLS) {
    ecoutes.push(
      onSnapshot(collection(base, c), (snap) => {
        const rows = snap.docs.map((d) => depuisFs(c, d.data()));
        distant = true;
        useChronos.getState().maj((dd) => ({ ...dd, [c]: rows }) as Donnees);
        distant = false;
      }),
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

export async function demarrerSync() {
  if (!db) return;
  const uid = await connexion();
  if (!uid) return;
  bureauCourant = useChronos.getState().parametres.bureau;
  // Premier envoi des données locales existantes, puis écoute.
  const etat = useChronos.getState();
  await pousser({ ...etat, arteres: [], arteresRuns: [], rtas: [], rtaRuns: [], parametres: { ...etat.parametres, bureau: "" } } as Donnees, etat).catch(() => undefined);
  ecouter(bureauCourant);
  useChronos.subscribe((s, p) => {
    if (s.parametres.bureau !== bureauCourant) {
      bureauCourant = s.parametres.bureau;
      ecouter(bureauCourant);
      return;
    }
    if (distant) return;
    pousser(p, s).catch(() => undefined);
  });
}
