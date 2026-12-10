import { useEffect, useRef, useState } from "react";
import { Flag, MapPin, Pause, Play, Route, SkipForward, Square, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { EmptyState } from "@/components/states";
import { useConfirm } from "@/hooks/use-confirm";
import {
  ajouterPosition,
  annulerSession,
  basculerPause,
  calculRta,
  demarrerArteres,
  demarrerSecteur,
  duree,
  ecouleMs,
  enregistrerArtere,
  enregistrerSecteur,
  km2,
  libelleSens,
  useChronos,
  v1,
  vitesse,
  type Sens,
} from "@/lib/chronos";
import { Cadran, Trace } from "./visuels";

export type EtatGps = "inactif" | "recherche" | "actif" | "refuse" | "indisponible";

/** Suivi GPS global : tourne tant qu'un chrono est actif (même en changeant d'onglet). */
export function useSuiviGps(): EtatGps {
  const actif = useChronos((s) => s.session !== null && s.session.pauseDepuisMs === null);
  const [etat, setEtat] = useState<EtatGps>("inactif");
  useEffect(() => {
    if (!actif) {
      setEtat("inactif");
      return;
    }
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setEtat("indisponible");
      return;
    }
    setEtat("recherche");
    let lock: { release: () => Promise<void> } | null = null;
    const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
    wl?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setEtat("actif");
        const atteint = ajouterPosition({ lat: pos.coords.latitude, lng: pos.coords.longitude }, pos.coords.accuracy);
        if (atteint) {
          enregistrerSecteur(true);
          toast.success("Distance atteinte — chrono de secteur arrêté et enregistré");
        }
      },
      (err) => setEtat(err.code === err.PERMISSION_DENIED ? "refuse" : "indisponible"),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    return () => {
      navigator.geolocation.clearWatch(id);
      lock?.release().catch(() => undefined);
    };
  }, [actif]);
  return etat;
}

function useMaintenant(actif: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!actif) return;
    const t = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(t);
  }, [actif]);
  return now;
}

const TEXTE_GPS: Record<EtatGps, string> = {
  inactif: "GPS en attente",
  recherche: "Recherche du signal GPS…",
  actif: "GPS actif",
  refuse: "Accès à la position refusé — autorisez la localisation pour ce site",
  indisponible: "Position GPS indisponible",
};

function PastilleGps({ etat }: { etat: EtatGps }) {
  const ton =
    etat === "actif"
      ? "bg-emerald-700"
      : etat === "recherche"
        ? "bg-amber-600"
        : etat === "inactif"
          ? "bg-zinc-500"
          : "bg-red-700";
  return (
    <p className="flex items-center gap-2 text-sm" role="status">
      <span className={`size-2.5 rounded-full ${ton}`} aria-hidden="true" />
      <MapPin className="size-4" aria-hidden="true" />
      {TEXTE_GPS[etat]}
    </p>
  );
}

/* ---------------- Chrono actif ---------------- */

function ChronoActif({ gps }: { gps: EtatGps }) {
  const session = useChronos((s) => s.session);
  const arteres = useChronos((s) => s.arteres);
  const rtas = useChronos((s) => s.rtas);
  const now = useMaintenant(true);
  const confirm = useConfirm();
  if (!session) return null;
  const ms = ecouleMs(session, now);
  const sec = ms / 1000;
  const enPause = session.pauseDepuisMs !== null;
  const gpsKm = session.gpsM / 1000;

  if (session.kind === "artere") {
    const item = session.file[session.index];
    const art = arteres.find((a) => a.id === item.artereId);
    const km = art ? (item.sens === "AB" ? art.kmAB : art.kmBA) : 0;
    const dernier = session.index === session.file.length - 1;
    return (
      <section aria-labelledby="chrono-titre" className="flex flex-col gap-4">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Artère {session.index + 1} de {session.file.length}
          </p>
          <h2 id="chrono-titre" className="text-xl font-semibold">{art?.rue ?? "Artère supprimée"}</h2>
          {art && <p className="text-sm">{libelleSens(art, item.sens)}</p>}
        </div>
        <Cadran temps={duree(sec)} secondes={sec} progression={null} legende={`${km2(km)} km prévus`} enPause={enPause} />
        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">Distance</dt><dd className="font-mono font-semibold">{km2(km)} km</dd></div>
          <div className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">Vitesse</dt><dd className="font-mono font-semibold">{v1(vitesse(km, sec))} km/h</dd></div>
          <div className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">GPS</dt><dd className="font-mono font-semibold">{km2(gpsKm)} km</dd></div>
        </dl>
        <PastilleGps etat={enPause ? "inactif" : gps} />
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="lg" onClick={basculerPause} aria-pressed={enPause}>
            {enPause ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
            {enPause ? "Reprendre" : "Pause"}
          </Button>
          {!dernier ? (
            <Button size="lg" onClick={() => enregistrerArtere(true)}>
              <SkipForward aria-hidden="true" /> Suivant
            </Button>
          ) : (
            <Button size="lg" onClick={() => { enregistrerArtere(false); toast.success("Chronos d'artères enregistrés"); }}>
              <Square aria-hidden="true" /> Arrêter
            </Button>
          )}
          {!dernier && (
            <Button variant="secondary" size="lg" className="col-span-2" onClick={() => { enregistrerArtere(false); toast.success("Chrono enregistré, série terminée"); }}>
              <Square aria-hidden="true" /> Arrêter ici
            </Button>
          )}
          <Button
            variant="ghost"
            className="col-span-2"
            onClick={async () => {
              if (await confirm({ title: "Annuler ce chrono ?", description: "Le temps de l'artère en cours ne sera pas enregistré.", destructive: true, confirmLabel: "Annuler le chrono", cancelLabel: "Continuer" })) annulerSession();
            }}
          >
            <X aria-hidden="true" /> Annuler l'artère en cours
          </Button>
        </div>
      </section>
    );
  }

  const rta = rtas.find((r) => r.id === session.rtaId);
  const calc = rta ? calculRta(rta) : null;
  const cibleKm = session.cibleM / 1000;
  const prog = session.cibleM > 0 ? session.gpsM / session.cibleM : 0;
  return (
    <section aria-labelledby="chrono-titre" className="flex flex-col gap-4">
      <div>
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Chrono de secteur</p>
        <h2 id="chrono-titre" className="text-xl font-semibold">RTA {rta?.code ?? "supprimé"}</h2>
        <p className="text-sm">{session.avecArrets ? `Avec arrêts : ${calc?.totalArrets ?? 0} arrêts prévus` : "Sans arrêts"}</p>
      </div>
      <Cadran temps={duree(sec)} secondes={sec} progression={prog} legende={`${km2(gpsKm)} / ${km2(cibleKm)} km`} enPause={enPause} />
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">Parcouru</dt><dd className="font-mono font-semibold">{km2(gpsKm)} km</dd></div>
        <div className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">Restant</dt><dd className="font-mono font-semibold">{km2(Math.max(0, cibleKm - gpsKm))} km</dd></div>
        <div className="rounded-md border p-2"><dt className="text-xs text-muted-foreground">Vitesse moy.</dt><dd className="font-mono font-semibold">{v1(vitesse(gpsKm, sec))} km/h</dd></div>
      </dl>
      {session.avecArrets && calc && (
        <ul className="grid grid-cols-4 gap-1 text-center text-xs" aria-label="Arrêts à faire">
          <li className="rounded border p-1">Relais<br /><b className="text-base">{calc.arrets.relais}</b></li>
          <li className="rounded border p-1">SLB<br /><b className="text-base">{calc.arrets.slb}</b></li>
          <li className="rounded border border-dashed p-1 text-muted-foreground">BPCOM<br /><b className="text-base">—</b><br /><span className="text-[10px]">non compté</span></li>
          <li className="rounded border p-1">PickUp<br /><b className="text-base">{calc.arrets.pickup}</b></li>
        </ul>
      )}
      <PastilleGps etat={enPause ? "inactif" : gps} />
      {session.trace.length > 1 && <Trace points={session.trace} titre="Trajet en cours" />}
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" size="lg" onClick={basculerPause} aria-pressed={enPause}>
          {enPause ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          {enPause ? "Reprendre" : "Pause"}
        </Button>
        <Button size="lg" onClick={() => { enregistrerSecteur(false); toast.success("Chrono de secteur enregistré"); }}>
          <Square aria-hidden="true" /> Arrêter
        </Button>
        <Button
          variant="ghost"
          className="col-span-2"
          onClick={async () => {
            if (await confirm({ title: "Annuler ce chrono ?", description: "Le temps et le trajet ne seront pas enregistrés.", destructive: true, confirmLabel: "Annuler le chrono", cancelLabel: "Continuer" })) annulerSession();
          }}
        >
          <X aria-hidden="true" /> Annuler sans enregistrer
        </Button>
      </div>
    </section>
  );
}

/* ---------------- Lanceur ---------------- */

function LanceurArteres() {
  const arteres = useChronos((s) => s.arteres);
  const [file, setFile] = useState<{ artereId: string; sens: Sens }[]>([]);
  if (!arteres.length) {
    return <EmptyState icon={Route} title="Aucune artère principale" description="Ajoutez des artères dans l'onglet Artères." />;
  }
  const pos = (id: string, sens: Sens) => file.findIndex((f) => f.artereId === id && f.sens === sens);
  const basculer = (id: string, sens: Sens) => {
    const i = pos(id, sens);
    setFile(i >= 0 ? file.filter((_, j) => j !== i) : [...file, { artereId: id, sens }]);
  };
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-2" aria-label="Artères disponibles">
        {arteres.map((a) => (
          <li key={a.id} className="rounded-md border p-2">
            <p className="font-medium">{a.rue}</p>
            <div className="mt-1 grid gap-1">
              {(["AB", "BA"] as Sens[]).map((s) => {
                const i = pos(a.id, s);
                return (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={i >= 0}
                    onClick={() => basculer(a.id, s)}
                    className="flex min-h-11 items-center gap-2 rounded-md border px-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-primary aria-pressed:bg-accent"
                  >
                    <span className={`grid size-6 shrink-0 place-items-center rounded-full border text-xs font-semibold ${i >= 0 ? "border-primary bg-primary text-primary-foreground" : ""}`}>
                      {i >= 0 ? i + 1 : ""}
                    </span>
                    <span className="min-w-0 flex-1">{libelleSens(a, s)}</span>
                    <span className="font-mono text-xs">{km2(s === "AB" ? a.kmAB : a.kmBA)} km</span>
                  </button>
                );
              })}
            </div>
          </li>
        ))}
      </ul>
      <Button size="lg" disabled={!file.length} onClick={() => demarrerArteres(file)}>
        <Play aria-hidden="true" /> Commencer {file.length > 0 ? `(${file.length})` : ""}
      </Button>
      {!file.length && <p className="text-xs text-muted-foreground">Choisissez au moins un sens d'artère.</p>}
    </div>
  );
}

function LanceurSecteur() {
  const rtas = useChronos((s) => s.rtas);
  const [rtaId, setRtaId] = useState("");
  const [avecArrets, setAvecArrets] = useState(true);
  const ref = useRef<HTMLSelectElement>(null);
  if (!rtas.length) {
    return <EmptyState icon={Flag} title="Aucun RTA" description="Ajoutez des RTA dans l'onglet Secteurs." />;
  }
  const rta = rtas.find((r) => r.id === rtaId) ?? rtas[0];
  const calc = calculRta(rta);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-1.5">
        <Label htmlFor="choix-rta">RTA</Label>
        <NativeSelect id="choix-rta" ref={ref} value={rta.id} onChange={(e) => setRtaId(e.target.value)}>
          {rtas.map((r) => (
            <NativeSelectOption key={r.id} value={r.id}>{r.code}</NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-center justify-between rounded-md border p-3">
        <Label htmlFor="avec-arrets">Avec les arrêts nécessaires</Label>
        <Switch id="avec-arrets" checked={avecArrets} onCheckedChange={setAvecArrets} />
      </div>
      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">À parcourir</dt><dd className="font-mono text-2xl font-semibold">{km2(calc.kmCible)} km</dd></div>
        <div className="rounded-md border p-3"><dt className="text-xs text-muted-foreground">Arrêts</dt><dd className="font-mono text-2xl font-semibold">{avecArrets ? calc.totalArrets : 0}</dd></div>
      </dl>
      {avecArrets && (
        <ul className="grid grid-cols-4 gap-1 text-center text-xs" aria-label="Détail des arrêts">
          <li className="rounded border p-1">Relais<br /><b className="text-base">{calc.arrets.relais}</b></li>
          <li className="rounded border p-1">SLB<br /><b className="text-base">{calc.arrets.slb}</b></li>
          <li className="rounded border border-dashed p-1 text-muted-foreground">BPCOM<br /><b className="text-base">—</b><br /><span className="text-[10px]">non compté</span></li>
          <li className="rounded border p-1">PickUp<br /><b className="text-base">{calc.arrets.pickup}</b></li>
        </ul>
      )}
      <Button size="lg" disabled={calc.metresCible <= 0} onClick={() => demarrerSecteur(rta.id, avecArrets, calc.metresCible)}>
        <Play aria-hidden="true" /> Commencer
      </Button>
    </div>
  );
}

export function PanneauChrono({ gps }: { gps: EtatGps }) {
  const enCours = useChronos((s) => s.session !== null);
  const [mode, setMode] = useState<"arteres" | "secteur">("arteres");
  if (enCours) return <ChronoActif gps={gps} />;
  return (
    <section aria-labelledby="lanceur-titre" className="flex flex-col gap-4">
      <h2 id="lanceur-titre" className="text-lg font-semibold">Nouveau chrono</h2>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1" role="group" aria-label="Type de chrono">
        {(["arteres", "secteur"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className="min-h-10 rounded-md text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-background aria-pressed:shadow-sm"
          >
            {m === "arteres" ? "Artères principales" : "Secteur (RTA)"}
          </button>
        ))}
      </div>
      {mode === "arteres" ? <LanceurArteres /> : <LanceurSecteur />}
    </section>
  );
}
