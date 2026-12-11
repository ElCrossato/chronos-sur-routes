import { useState, type FormEvent } from "react";
import { ExternalLink, Loader2, MapPinned, Pencil, Plus, Route, Trash2 } from "lucide-react";
import { adresseIntersection, distanceGoogle, googleActif } from "@/lib/google";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EmptyState } from "@/components/states";
import { useConfirm } from "@/hooks/use-confirm";
import {
  arrondi2,
  dateFr,
  duree,
  heureFr,
  km2,
  libelleSens,
  lienGoogleMaps,
  uid,
  useChronos,
  v1,
  vitesse,
  libelleMoment,
  momentSens,
  type Artere,
  type Moment,
  type ArtereRun,
  type Sens,
} from "@/lib/chronos";

export function moyenneArtere(runs: ArtereRun[]) {
  const parSens = (s: Sens) => runs.filter((r) => r.sens === s);
  const moy = (rs: ArtereRun[]) =>
    rs.length ? { sec: rs.reduce((t, r) => t + r.dureeSec, 0) / rs.length, km: rs.reduce((t, r) => t + r.km, 0) / rs.length } : null;
  const ab = moy(parSens("AB"));
  const ba = moy(parSens("BA"));
  const ok = [ab, ba].filter((x): x is { sec: number; km: number } => x !== null);
  if (!ok.length) return null;
  const sec = ok.reduce((t, x) => t + x.sec, 0) / ok.length;
  const km = ok.reduce((t, x) => t + x.km, 0) / ok.length;
  return { ab, ba, sec, km, kmh: vitesse(km, sec), deuxSens: ok.length === 2 };
}

function Formulaire({ initial, onFini }: { initial: Artere | null; onFini: () => void }) {
  const maj = useChronos((s) => s.maj);
  const ville = useChronos((s) => s.parametres.ville);
  const [f, setF] = useState({
    rue: initial?.rue ?? "",
    interA: initial?.interA ?? "",
    interB: initial?.interB ?? "",
    kmAB: initial ? String(initial.kmAB).replace(".", ",") : "",
    kmBA: initial ? String(initial.kmBA).replace(".", ",") : "",
  });
  const [sensAM, setSensAM] = useState<Sens | null>(initial?.sensAM ?? null);
  const [calcul, setCalcul] = useState(false);
  const num = (v: string) => Number(v.replace(",", "."));
  const calculerGoogle = async () => {
    setCalcul(true);
    try {
      const a = adresseIntersection(f.rue, f.interA, ville);
      const b = adresseIntersection(f.rue, f.interB, ville);
      const [ab, ba] = await Promise.all([distanceGoogle(a, b), distanceGoogle(b, a)]);
      setF((x) => ({ ...x, kmAB: String(ab).replace(".", ","), kmBA: String(ba).replace(".", ",") }));
      toast.success(`Google Maps : ${String(ab).replace(".", ",")} km / ${String(ba).replace(".", ",")} km`);
    } catch {
      toast.error("Google Maps n'a pas pu calculer la distance. Vérifiez les noms de rues ou entrez-la manuellement.");
    } finally {
      setCalcul(false);
    }
  };
  const valide = f.rue.trim() && f.interA.trim() && f.interB.trim() && num(f.kmAB) > 0 && num(f.kmBA) > 0 && sensAM !== null;
  const brouillon: Artere = { id: "x", rue: f.rue, interA: f.interA, interB: f.interB, kmAB: 0, kmBA: 0 };
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (!valide) return;
    const a: Artere = {
      id: initial?.id ?? uid(),
      rue: f.rue.trim(),
      interA: f.interA.trim(),
      interB: f.interB.trim(),
      kmAB: arrondi2(num(f.kmAB)),
      kmBA: arrondi2(num(f.kmBA)),
      // Firestore refuse les champs « undefined » : on n'ajoute sensAM que s'il est choisi.
      ...(sensAM ? { sensAM } : {}),
    };
    maj((d) => ({ ...d, arteres: initial ? d.arteres.map((x) => (x.id === a.id ? a : x)) : [...d.arteres, a] }));
    toast.success(initial ? "Artère modifiée" : "Artère ajoutée");
    onFini();
  };
  const champ = (k: keyof typeof f, label: string, extra?: Partial<React.ComponentProps<typeof Input>>) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`f-${k}`}>{label}</Label>
      <Input id={`f-${k}`} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} {...extra} />
    </div>
  );
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3 rounded-lg border p-3" aria-label={initial ? "Modifier l'artère" : "Nouvelle artère"}>
      {champ("rue", "Rue / boulevard (artère principale)", { required: true, placeholder: "Boul. Cousineau" })}
      <div className="grid grid-cols-2 gap-2">
        {champ("interA", "Intersection A", { required: true, placeholder: "Chemin de Chambly" })}
        {champ("interB", "Intersection B", { required: true, placeholder: "Boul. Gaétan-Boucher" })}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {champ("kmAB", "Distance A → B (km)", { inputMode: "decimal", required: true, placeholder: "0,00" })}
        {champ("kmBA", "Distance B → A (km)", { inputMode: "decimal", required: true, placeholder: "0,00" })}
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Quel sens est chronométré en avant-midi (AM) ?</legend>
        <div className="grid gap-2" role="radiogroup" aria-label="Sens chronométré en avant-midi">
          {(["AB", "BA"] as Sens[]).map((s) => {
            const a = f.interA.trim() || "A";
            const b = f.interB.trim() || "B";
            const am = s === "AB" ? `${a} → ${b}` : `${b} → ${a}`;
            const pm = s === "AB" ? `${b} → ${a}` : `${a} → ${b}`;
            return (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={sensAM === s}
                onClick={() => setSensAM(s)}
                className="flex min-h-11 flex-col items-start gap-0.5 rounded-md border px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring aria-checked:border-primary aria-checked:bg-accent"
              >
                <span className="flex flex-wrap items-center gap-2"><BadgeMoment moment="AM" /> <span className="font-medium">{s === "AB" ? "A → B" : "B → A"}</span> <span className="text-muted-foreground">{am}</span></span>
                <span className="flex flex-wrap items-center gap-2"><BadgeMoment moment="PM" /> <span className="font-medium">{s === "AB" ? "B → A" : "A → B"}</span> <span className="text-muted-foreground">{pm}</span></span>
              </button>
            );
          })}
        </div>
        {sensAM === null && <p className="text-xs text-muted-foreground">Choisissez le sens AM ; l'autre sens sera PM.</p>}
      </fieldset>
      {googleActif && (
        <Button type="button" variant="secondary" disabled={calcul || !(f.rue.trim() && f.interA.trim() && f.interB.trim())} onClick={calculerGoogle}>
          {calcul ? <Loader2 className="animate-spin" aria-hidden="true" /> : <MapPinned aria-hidden="true" />}
          Calculer les 2 sens avec Google Maps
        </Button>
      )}
      {f.rue.trim() && f.interA.trim() && f.interB.trim() && (
        <div className="flex flex-wrap gap-3 text-sm">
          {(["AB", "BA"] as Sens[]).map((s) => (
            <a key={s} href={lienGoogleMaps(brouillon, s, ville)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary underline underline-offset-2">
              <ExternalLink className="size-3.5" aria-hidden="true" />
              Distance {s === "AB" ? "A → B" : "B → A"} dans Google Maps
              <span className="sr-only">(nouvel onglet)</span>
            </a>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Button type="submit" disabled={!valide}>{initial ? "Enregistrer" : "Ajouter l'artère"}</Button>
        <Button type="button" variant="ghost" onClick={onFini}>Annuler</Button>
      </div>
    </form>
  );
}

export function BadgeMoment({ moment }: { moment?: Moment | null }) {
  if (!moment) return <span className="rounded border border-dashed px-1.5 py-0.5 text-xs font-normal text-muted-foreground">AM/PM ?</span>;
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-xs font-semibold ${moment === "AM" ? "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100" : "bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100"}`}
      title={libelleMoment(moment)}
    >
      {moment}
    </span>
  );
}

export function ListeRuns({ runs, onSupprimer }: { runs: ArtereRun[]; onSupprimer: (id: string) => void }) {
  if (!runs.length) return <p className="text-xs text-muted-foreground">Aucun chrono.</p>;
  return (
    <table className="w-full text-xs">
      <caption className="sr-only">Chronos effectués</caption>
      <thead>
        <tr className="text-left text-muted-foreground">
          <th scope="col" className="py-1 font-medium">Date</th>
          <th scope="col" className="font-medium">Début–Fin</th>
          <th scope="col" className="text-right font-medium">Temps</th>
          <th scope="col" className="text-right font-medium">km/h</th>
          <th scope="col"><span className="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody>
        {runs.map((r) => (
          <tr key={r.id} className="border-t">
            <td className="py-1">{dateFr(r.debut)}</td>
            <td>{heureFr(r.debut)}–{heureFr(r.fin)}</td>
            <td className="text-right font-mono">{duree(r.dureeSec)}</td>
            <td className="text-right font-mono">{v1(vitesse(r.km, r.dureeSec))}</td>
            <td className="text-right">
              <Button variant="ghost" size="icon" className="size-8" aria-label={`Supprimer le chrono du ${dateFr(r.debut)} à ${heureFr(r.debut)}`} onClick={() => onSupprimer(r.id)}>
                <Trash2 aria-hidden="true" />
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function PanneauArteres() {
  const arteres = useChronos((s) => s.arteres);
  const runs = useChronos((s) => s.arteresRuns);
  const ville = useChronos((s) => s.parametres.ville);
  const maj = useChronos((s) => s.maj);
  const confirm = useConfirm();
  const [edition, setEdition] = useState<Artere | "nouveau" | null>(null);

  const supprimerRun = async (id: string) => {
    if (await confirm({ title: "Supprimer ce chrono ?", destructive: true, confirmLabel: "Supprimer" })) {
      maj((d) => ({ ...d, arteresRuns: d.arteresRuns.filter((r) => r.id !== id) }));
    }
  };
  const supprimerArtere = async (a: Artere) => {
    if (await confirm({ title: `Supprimer ${a.rue} ?`, description: "Ses chronos seront aussi supprimés.", destructive: true, confirmLabel: "Supprimer" })) {
      maj((d) => ({ ...d, arteres: d.arteres.filter((x) => x.id !== a.id), arteresRuns: d.arteresRuns.filter((r) => r.artereId !== a.id) }));
    }
  };

  return (
    <section aria-labelledby="arteres-titre" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="arteres-titre" className="text-lg font-semibold">Artères principales <span className="text-sm font-normal text-muted-foreground">({arteres.length})</span></h2>
        {edition === null && (
          <Button size="sm" onClick={() => setEdition("nouveau")}><Plus aria-hidden="true" /> Ajouter</Button>
        )}
      </div>
      {edition !== null && <Formulaire key={edition === "nouveau" ? "n" : edition.id} initial={edition === "nouveau" ? null : edition} onFini={() => setEdition(null)} />}
      {!arteres.length && edition === null && <EmptyState icon={Route} title="Aucune artère principale" />}
      <ul className="flex flex-col gap-3">
        {arteres.map((a) => {
          const rs = runs.filter((r) => r.artereId === a.id);
          const m = moyenneArtere(rs);
          return (
            <li key={a.id} className="rounded-lg border bg-card p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold">{a.rue}</h3>
                  <p className="text-xs text-muted-foreground">{a.interA} ↔ {a.interB}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Modifier ${a.rue}`} onClick={() => setEdition(a)}><Pencil aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Supprimer ${a.rue}`} onClick={() => supprimerArtere(a)}><Trash2 aria-hidden="true" /></Button>
              </div>
              {(["AB", "BA"] as Sens[]).map((s) => (
                <div key={s} className="mt-3 border-t pt-2">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                    <span className="flex flex-wrap items-center gap-2 font-medium"><BadgeMoment moment={momentSens(a, s)} /> {libelleSens(a, s)}</span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono">{km2(s === "AB" ? a.kmAB : a.kmBA)} km</span>
                      <a href={lienGoogleMaps(a, s, ville)} target="_blank" rel="noopener noreferrer" aria-label={`Voir ${libelleSens(a, s)} dans Google Maps (nouvel onglet)`} className="text-primary">
                        <ExternalLink className="size-4" aria-hidden="true" />
                      </a>
                    </span>
                  </div>
                  <ListeRuns runs={rs.filter((r) => r.sens === s)} onSupprimer={supprimerRun} />
                </div>
              ))}
              {m && (
                <p className="mt-2 rounded-md bg-muted p-2 text-sm">
                  Moyenne {m.deuxSens ? "des 2 sens" : "(1 seul sens chronométré)"} : <b className="font-mono">{duree(m.sec)}</b> · <b className="font-mono">{v1(m.kmh)} km/h</b>
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
