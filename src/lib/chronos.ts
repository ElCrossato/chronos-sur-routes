import { create } from "zustand";

/* ---------- Types ---------- */

export interface Parametres {
  bureau: string;
  depot: string;
  ville: string;
  agent1: string;
  agent2: string;
}

export type Sens = "AB" | "BA";

export interface Artere {
  id: string;
  rue: string;
  interA: string;
  interB: string;
  kmAB: number;
  kmBA: number;
}

export interface ArtereRun {
  id: string;
  artereId: string;
  sens: Sens;
  debut: string; // ISO
  fin: string; // ISO
  dureeSec: number;
  km: number; // distance planifiée
  kmGps: number | null;
}

export interface Rta {
  id: string;
  code: string;
  metres: number;
  relais: number;
  slb: number;
  bpcom: number;
  pickup: number;
}

export interface RtaRun {
  id: string;
  rtaId: string;
  avecArrets: boolean;
  debut: string;
  fin: string;
  dureeSec: number;
  kmCible: number;
  kmParcourus: number;
  arretsPrevus: number;
  arretAuto: boolean;
  trace: [number, number][];
}

export interface Point {
  lat: number;
  lng: number;
}

interface SessionBase {
  segDebutMs: number; // wall-clock start of current segment
  pauseCumulMs: number;
  pauseDepuisMs: number | null;
  gpsM: number;
  dernierPoint: Point | null;
  trace: [number, number][];
}

export interface SessionArtere extends SessionBase {
  kind: "artere";
  file: { artereId: string; sens: Sens }[];
  index: number;
}

export interface SessionSecteur extends SessionBase {
  kind: "secteur";
  rtaId: string;
  avecArrets: boolean;
  cibleM: number;
}

export type Session = SessionArtere | SessionSecteur;

export interface Donnees {
  version: 1;
  parametres: Parametres;
  arteres: Artere[];
  arteresRuns: ArtereRun[];
  rtas: Rta[];
  rtaRuns: RtaRun[];
  session: Session | null;
}

/* ---------- Calculs ---------- */

export const arrondi2 = (n: number) => Math.round(n * 100) / 100;

/** 10 % arrondi à l'unité supérieure. */
export const dixPourcent = (n: number) => Math.ceil(Math.max(0, n) * 0.1 - 1e-9);

export function calculRta(r: Rta) {
  // Distance : 10 % des mètres GéoRoute, divisé par 2, arrondi au mètre supérieur.
  const metresCible = Math.ceil((Math.max(0, r.metres) * 0.1) / 2 - 1e-9);
  const kmCible = arrondi2(metresCible / 1000);
  const arrets = {
    relais: dixPourcent(r.relais),
    slb: dixPourcent(r.slb),
    bpcom: dixPourcent(r.bpcom),
    pickup: dixPourcent(r.pickup),
  };
  // Les BPCOM sont saisis pour référence mais n'entrent PAS dans le nombre d'arrêts.
  const totalArrets = arrets.relais + arrets.slb + arrets.pickup;
  return { metresCible, kmCible, arrets, totalArrets };
}

export const vitesse = (km: number, sec: number) => (sec > 0 ? (km / sec) * 3600 : 0);

export function distanceM(a: Point, b: Point) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function ecouleMs(s: Session, now: number) {
  const fin = s.pauseDepuisMs ?? now;
  return Math.max(0, fin - s.segDebutMs - s.pauseCumulMs);
}

/* ---------- Formatage ---------- */

const nf2 = new Intl.NumberFormat("fr-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf1 = new Intl.NumberFormat("fr-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const km2 = (n: number) => nf2.format(n);
export const v1 = (n: number) => nf1.format(n);

export function duree(sec: number) {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(r).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export const dateFr = (iso: string) =>
  new Date(iso).toLocaleDateString("fr-CA", { year: "numeric", month: "2-digit", day: "2-digit" });
export const heureFr = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

export function libelleSens(a: Artere, sens: Sens) {
  return sens === "AB" ? `${a.interA} → ${a.interB}` : `${a.interB} → ${a.interA}`;
}

export function lienGoogleMaps(a: Artere, sens: Sens, ville: string) {
  const v = ville.trim() ? `, ${ville.trim()}` : "";
  const o = `${a.rue} & ${sens === "AB" ? a.interA : a.interB}${v}`;
  const d = `${a.rue} & ${sens === "AB" ? a.interB : a.interA}${v}`;
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(o)}&destination=${encodeURIComponent(d)}`;
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;

/* ---------- Données de départ ---------- */

function exemple(): Donnees {
  return {
    version: 1,
    parametres: { bureau: "", depot: "", ville: "", agent1: "", agent2: "" },
    arteres: [],
    arteresRuns: [],
    rtas: [],
    rtaRuns: [],
    session: null,
  };
}

function arrondi6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

/* ---------- Persistance (navigateur) ---------- */

export const STORAGE_KEY = "chronos-sur-routes:v1";

function valide(x: unknown): x is Donnees {
  if (!x || typeof x !== "object") return false;
  const d = x as Partial<Donnees>;
  return (
    d.version === 1 &&
    !!d.parametres &&
    Array.isArray(d.arteres) &&
    Array.isArray(d.arteresRuns) &&
    Array.isArray(d.rtas) &&
    Array.isArray(d.rtaRuns)
  );
}

type EtatStockage = "ok" | "indisponible" | "illisible" | "echec";

function lire(): { data: Donnees; etat: EtatStockage } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { data: exemple(), etat: "ok" };
    const parsed: unknown = JSON.parse(raw);
    if (valide(parsed)) return { data: { ...parsed, session: parsed.session ?? null }, etat: "ok" };
    return { data: exemple(), etat: "illisible" };
  } catch {
    return { data: exemple(), etat: "indisponible" };
  }
}

const initial = lire();

interface Store extends Donnees {
  stockage: EtatStockage;
  maj: (fn: (d: Donnees) => Donnees) => void;
  recharger: () => void;
}

function extraire(s: Store): Donnees {
  return {
    version: 1,
    parametres: s.parametres,
    arteres: s.arteres,
    arteresRuns: s.arteresRuns,
    rtas: s.rtas,
    rtaRuns: s.rtaRuns,
    session: s.session,
  };
}

export const useChronos = create<Store>((set, get) => ({
  ...initial.data,
  stockage: initial.etat,
  maj: (fn) => {
    const actuel = get();
    let base = extraire(actuel);
    if (actuel.stockage === "ok") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const p: unknown = JSON.parse(raw);
          if (valide(p)) base = { ...p, session: p.session ?? null };
        }
      } catch {
        /* garde la version en mémoire */
      }
    }
    const next = fn(base);
    let stockage: EtatStockage = actuel.stockage;
    if (stockage !== "illisible") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        stockage = "ok";
      } catch {
        stockage = "echec";
      }
    }
    set({ ...next, stockage });
  },
  recharger: () => {
    const r = lire();
    if (r.etat === "ok") set({ ...r.data, stockage: "ok" });
  },
}));

if (typeof window !== "undefined") {
  window.addEventListener("storage", (e) => {
    if (e.key === STORAGE_KEY) useChronos.getState().recharger();
  });
}

/* ---------- Actions de chrono ---------- */

export function demarrerArteres(file: { artereId: string; sens: Sens }[]) {
  if (!file.length) return;
  useChronos.getState().maj((d) => ({
    ...d,
    session: {
      kind: "artere",
      file,
      index: 0,
      segDebutMs: Date.now(),
      pauseCumulMs: 0,
      pauseDepuisMs: null,
      gpsM: 0,
      dernierPoint: null,
      trace: [],
    },
  }));
}

export function demarrerSecteur(rtaId: string, avecArrets: boolean, cibleM: number) {
  useChronos.getState().maj((d) => ({
    ...d,
    session: {
      kind: "secteur",
      rtaId,
      avecArrets,
      cibleM,
      segDebutMs: Date.now(),
      pauseCumulMs: 0,
      pauseDepuisMs: null,
      gpsM: 0,
      dernierPoint: null,
      trace: [],
    },
  }));
}

export function basculerPause() {
  useChronos.getState().maj((d) => {
    const s = d.session;
    if (!s) return d;
    const now = Date.now();
    const ns: Session =
      s.pauseDepuisMs === null
        ? { ...s, pauseDepuisMs: now }
        : { ...s, pauseCumulMs: s.pauseCumulMs + (now - s.pauseDepuisMs), pauseDepuisMs: null, dernierPoint: null };
    return { ...d, session: ns };
  });
}

/** Enregistre l'artère en cours. `continuer` = Suivant. */
export function enregistrerArtere(continuer: boolean) {
  useChronos.getState().maj((d) => {
    const s = d.session;
    if (!s || s.kind !== "artere") return d;
    const now = Date.now();
    const item = s.file[s.index];
    const art = d.arteres.find((a) => a.id === item.artereId);
    const run: ArtereRun = {
      id: uid(),
      artereId: item.artereId,
      sens: item.sens,
      debut: new Date(s.segDebutMs).toISOString(),
      fin: new Date(now).toISOString(),
      dureeSec: Math.round(ecouleMs(s, now) / 1000),
      km: art ? (item.sens === "AB" ? art.kmAB : art.kmBA) : 0,
      kmGps: s.gpsM > 0 ? arrondi2(s.gpsM / 1000) : null,
    };
    const suivant = continuer && s.index < s.file.length - 1;
    return {
      ...d,
      arteresRuns: [...d.arteresRuns, run],
      session: suivant
        ? { ...s, index: s.index + 1, segDebutMs: now, pauseCumulMs: 0, pauseDepuisMs: null, gpsM: 0, trace: [], dernierPoint: s.dernierPoint }
        : null,
    };
  });
}

export function enregistrerSecteur(auto: boolean) {
  useChronos.getState().maj((d) => {
    const s = d.session;
    if (!s || s.kind !== "secteur") return d;
    const now = Date.now();
    const rta = d.rtas.find((r) => r.id === s.rtaId);
    const calc = rta ? calculRta(rta) : null;
    const run: RtaRun = {
      id: uid(),
      rtaId: s.rtaId,
      avecArrets: s.avecArrets,
      debut: new Date(s.segDebutMs).toISOString(),
      fin: new Date(now).toISOString(),
      dureeSec: Math.round(ecouleMs(s, now) / 1000),
      kmCible: arrondi2(s.cibleM / 1000),
      kmParcourus: arrondi2(s.gpsM / 1000),
      arretsPrevus: s.avecArrets && calc ? calc.totalArrets : 0,
      arretAuto: auto,
      trace: s.trace,
    };
    return { ...d, rtaRuns: [...d.rtaRuns, run], session: null };
  });
}

export function annulerSession() {
  useChronos.getState().maj((d) => ({ ...d, session: null }));
}

/** Ajoute une position GPS à la session active. Renvoie true si la cible secteur est atteinte. */
export function ajouterPosition(p: Point, precision: number): boolean {
  let atteint = false;
  useChronos.getState().maj((d) => {
    const s = d.session;
    if (!s || s.pauseDepuisMs !== null) return d;
    if (precision > 50) return d;
    const pt: [number, number] = [arrondi6(p.lat), arrondi6(p.lng)];
    if (!s.dernierPoint) {
      return { ...d, session: { ...s, dernierPoint: p, trace: [...s.trace, pt] } };
    }
    const m = distanceM(s.dernierPoint, p);
    if (m < 5 || m > 400) return d; // bruit GPS / saut
    const gpsM = s.gpsM + m;
    const trace = s.trace.length < 3000 ? [...s.trace, pt] : s.trace;
    const ns = { ...s, gpsM, dernierPoint: p, trace } as Session;
    if (ns.kind === "secteur" && gpsM >= ns.cibleM) atteint = true;
    return { ...d, session: ns };
  });
  return atteint;
}
