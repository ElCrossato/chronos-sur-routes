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

/** Moment de la journée où l'artère doit être chronométrée. */
export type Moment = "AM" | "PM";
export const libelleMoment = (m: Moment) => (m === "AM" ? "Avant-midi (AM)" : "Après-midi (PM)");
/** AM ou PM pour un sens de l'artère (null si pas encore choisi). */
export const momentSens = (a: { sensAM?: Sens }, s: Sens): Moment | null => (a.sensAM ? (s === a.sensAM ? "AM" : "PM") : null);

export interface Artere {
  id: string;
  rue: string;
  interA: string;
  interB: string;
  kmAB: number;
  kmBA: number;
  /** Sens chronométré en avant-midi (AM) ; l'autre sens est en après-midi (PM). */
  sensAM?: Sens;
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

/** Vue de travail : les données du bureau actif + le chrono en cours. */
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
    pickup: dixPourcent(r.pickup),
  };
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

/* ---------- Bureaux ---------- */

/** Toutes les données d'un bureau (artères, RTA et leurs chronos). */
export interface Bureau {
  id: string;
  parametres: Parametres;
  arteres: Artere[];
  arteresRuns: ArtereRun[];
  rtas: Rta[];
  rtaRuns: RtaRun[];
}

export interface BureauResume {
  id: string;
  parametres: Parametres;
  nbChronos: number;
}

interface Stocke {
  version: 2;
  bureaux: Bureau[];
  actifId: string;
  session: Session | null;
  /** Codes de bureaux retirés de cet appareil (leurs données restent dans Firebase). */
  retires?: string[];
}

export const codeBureau = (b: string) => b.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "_") || "SANS_BUREAU";

export const nomBureau = (p: Parametres) =>
  [p.bureau.trim() || "Bureau ?", p.depot.trim()].filter(Boolean).join(" · ");

function sansBpcom(rtas: Rta[]): Rta[] {
  return rtas.map((r) => ({ id: r.id, code: r.code, metres: r.metres, relais: r.relais, slb: r.slb, pickup: r.pickup }));
}

function bureauDepuis(d: Omit<Donnees, "version" | "session">, id = uid()): Bureau {
  return { id, parametres: d.parametres, arteres: d.arteres, arteresRuns: d.arteresRuns, rtas: sansBpcom(d.rtas), rtaRuns: d.rtaRuns };
}

function exempleStocke(): Stocke {
  const e = exemple();
  const b = bureauDepuis(e);
  return { version: 2, bureaux: [b], actifId: b.id, session: null };
}

/* ---------- Persistance (navigateur) ---------- */

export const STORAGE_KEY = "chronos-sur-routes:v1";

function estBureau(x: unknown): x is Bureau {
  if (!x || typeof x !== "object") return false;
  const b = x as Partial<Bureau>;
  return typeof b.id === "string" && !!b.parametres && Array.isArray(b.arteres) && Array.isArray(b.arteresRuns) && Array.isArray(b.rtas) && Array.isArray(b.rtaRuns);
}

/** Lit le format actuel (v2) ou migre l'ancien format à un seul bureau (v1). */
function normaliser(x: unknown): Stocke | null {
  if (!x || typeof x !== "object") return null;
  const d = x as Record<string, unknown>;
  if (d.version === 2 && Array.isArray(d.bureaux) && d.bureaux.length > 0 && d.bureaux.every(estBureau)) {
    const bureaux = (d.bureaux as Bureau[]).map((b) => ({ ...b, rtas: sansBpcom(b.rtas) }));
    const actifId = typeof d.actifId === "string" && bureaux.some((b) => b.id === d.actifId) ? d.actifId : bureaux[0].id;
    const retires = Array.isArray(d.retires) ? (d.retires as unknown[]).filter((x): x is string => typeof x === "string") : [];
    return { version: 2, bureaux, actifId, session: (d.session as Session | null) ?? null, retires };
  }
  const v1 = x as Partial<Donnees>;
  if (v1.version === 1 && v1.parametres && Array.isArray(v1.arteres) && Array.isArray(v1.arteresRuns) && Array.isArray(v1.rtas) && Array.isArray(v1.rtaRuns)) {
    const b = bureauDepuis(v1 as Donnees);
    return { version: 2, bureaux: [b], actifId: b.id, session: v1.session ?? null };
  }
  return null;
}

type EtatStockage = "ok" | "indisponible" | "illisible" | "echec";

function lire(): { data: Stocke; etat: EtatStockage } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return { data: exempleStocke(), etat: "ok" };
    const n = normaliser(JSON.parse(raw));
    if (n) return { data: n, etat: "ok" };
    return { data: exempleStocke(), etat: "illisible" };
  } catch {
    return { data: exempleStocke(), etat: "indisponible" };
  }
}

function actif(st: Stocke): Bureau {
  return st.bureaux.find((b) => b.id === st.actifId) ?? st.bureaux[0];
}

function vue(st: Stocke): Donnees {
  const b = actif(st);
  return { version: 1, parametres: b.parametres, arteres: b.arteres, arteresRuns: b.arteresRuns, rtas: b.rtas, rtaRuns: b.rtaRuns, session: st.session };
}

function resumes(st: Stocke): BureauResume[] {
  return st.bureaux.map((b) => ({ id: b.id, parametres: b.parametres, nbChronos: b.arteresRuns.length + b.rtaRuns.length }));
}

function etatDepuis(st: Stocke) {
  return { ...vue(st), bureaux: resumes(st), actifId: actif(st).id };
}

interface Store extends Donnees {
  bureaux: BureauResume[];
  actifId: string;
  stockage: EtatStockage;
  /** Modifie les données du bureau actif (et le chrono en cours). */
  maj: (fn: (d: Donnees) => Donnees) => void;
  recharger: () => void;
  ajouterBureau: (p: Parametres) => string;
  /** Ajoute (sans changer de bureau actif) les bureaux trouvés dans Firebase. */
  importerBureaux: (liste: Parametres[]) => void;
  choisirBureau: (id: string) => void;
  supprimerBureau: (id: string) => void;
}

const initial = lire();
let courant: Stocke = initial.data;

export const useChronos = create<Store>((set, get) => {
  /** Applique un changement au stockage complet puis l'enregistre. */
  const ecrire = (fn: (st: Stocke) => Stocke) => {
    const etat = get().stockage;
    let base = courant;
    if (etat === "ok") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const n = normaliser(JSON.parse(raw));
          if (n) base = n;
        }
      } catch {
        /* garde la version en mémoire */
      }
    }
    const next = fn(base);
    let stockage: EtatStockage = etat;
    if (stockage !== "illisible") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        stockage = "ok";
      } catch {
        stockage = "echec";
      }
    }
    courant = next;
    set({ ...etatDepuis(next), stockage });
  };
  return {
    ...etatDepuis(initial.data),
    stockage: initial.etat,
    maj: (fn) =>
      ecrire((st) => {
        const b = actif(st);
        const n = fn(vue(st));
        const nb: Bureau = { ...b, parametres: n.parametres, arteres: n.arteres, arteresRuns: n.arteresRuns, rtas: n.rtas, rtaRuns: n.rtaRuns };
        return { ...st, bureaux: st.bureaux.map((x) => (x.id === b.id ? nb : x)), session: n.session };
      }),
    recharger: () => {
      const r = lire();
      if (r.etat === "ok") {
        courant = r.data;
        set({ ...etatDepuis(r.data), stockage: "ok" });
      }
    },
    ajouterBureau: (p) => {
      const id = uid();
      ecrire((st) => ({
        ...st,
        bureaux: [...st.bureaux, { id, parametres: p, arteres: [], arteresRuns: [], rtas: [], rtaRuns: [] }],
        actifId: st.session ? st.actifId : id,
        retires: (st.retires ?? []).filter((c) => c !== codeBureau(p.bureau)),
      }));
      return id;
    },
    importerBureaux: (liste) =>
      ecrire((st) => {
        const connus = new Set([...st.bureaux.map((b) => codeBureau(b.parametres.bureau)), ...(st.retires ?? [])]);
        const nouveaux: Bureau[] = [];
        for (const p of liste) {
          const c = codeBureau(p.bureau);
          if (!p.bureau.trim() || connus.has(c)) continue;
          connus.add(c);
          nouveaux.push({ id: uid(), parametres: p, arteres: [], arteresRuns: [], rtas: [], rtaRuns: [] });
        }
        if (!nouveaux.length) return st;
        // Remplace le bureau vide de départ s'il n'a jamais été utilisé.
        const vide = (b: Bureau) => !b.parametres.bureau.trim() && !b.arteres.length && !b.rtas.length && !b.arteresRuns.length && !b.rtaRuns.length;
        const garder = st.bureaux.filter((b) => !(vide(b) && !st.session));
        const bureaux = [...garder, ...nouveaux];
        const actifId = bureaux.some((b) => b.id === st.actifId) ? st.actifId : bureaux[0].id;
        return { ...st, bureaux, actifId };
      }),
    choisirBureau: (id) =>
      ecrire((st) => (st.session || !st.bureaux.some((b) => b.id === id) ? st : { ...st, actifId: id })),
    supprimerBureau: (id) =>
      ecrire((st) => {
        if (st.bureaux.length <= 1) return st;
        if (st.session && st.actifId === id) return st;
        const retire = st.bureaux.find((b) => b.id === id);
        const bureaux = st.bureaux.filter((b) => b.id !== id);
        const retires = retire && retire.parametres.bureau.trim() ? [...(st.retires ?? []), codeBureau(retire.parametres.bureau)] : st.retires ?? [];
        return { ...st, bureaux, actifId: st.actifId === id ? bureaux[0].id : st.actifId, retires };
      }),
  };
});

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
