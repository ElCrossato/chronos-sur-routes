import { useState, type FormEvent } from "react";
import { ChevronDown, Flag, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { EmptyState } from "@/components/states";
import { useConfirm } from "@/hooks/use-confirm";
import { calculRta, dateFr, duree, heureFr, km2, uid, useChronos, v1, vitesse, type Rta } from "@/lib/chronos";
import { TraceAuto as Trace } from "./carte-google";

const CHAMPS: { k: keyof Omit<Rta, "id" | "code">; label: string }[] = [
  { k: "metres", label: "Mètres (GéoRoute)" },
  { k: "relais", label: "Boîtes à relais" },
  { k: "slb", label: "SLB" },
  { k: "bpcom", label: "BPCOM" },
  { k: "pickup", label: "PickUp client" },
];

function Formulaire({ initial, onFini }: { initial: Rta | null; onFini: () => void }) {
  const maj = useChronos((s) => s.maj);
  const [f, setF] = useState<Record<string, string>>({
    code: initial?.code ?? "",
    metres: initial ? String(initial.metres) : "",
    relais: initial ? String(initial.relais) : "",
    slb: initial ? String(initial.slb) : "",
    bpcom: initial ? String(initial.bpcom) : "",
    pickup: initial ? String(initial.pickup) : "",
  });
  const n = (v: string) => Math.max(0, Math.floor(Number(v.replace(/\s/g, "").replace(",", ".")) || 0));
  const apercu: Rta = { id: "x", code: f.code, metres: n(f.metres), relais: n(f.relais), slb: n(f.slb), bpcom: n(f.bpcom), pickup: n(f.pickup) };
  const c = calculRta(apercu);
  const valide = f.code.trim() !== "" && apercu.metres > 0;
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (!valide) return;
    const r: Rta = { ...apercu, id: initial?.id ?? uid(), code: f.code.trim().toUpperCase() };
    maj((d) => ({ ...d, rtas: initial ? d.rtas.map((x) => (x.id === r.id ? r : x)) : [...d.rtas, r] }));
    toast.success(initial ? "RTA modifié" : "RTA ajouté");
    onFini();
  };
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3 rounded-lg border p-3" aria-label={initial ? "Modifier le RTA" : "Nouveau RTA"}>
      <div className="grid gap-1.5">
        <Label htmlFor="rta-code">RTA</Label>
        <Input id="rta-code" required value={f.code} placeholder="J4T" onChange={(e) => setF({ ...f, code: e.target.value })} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        {CHAMPS.map(({ k, label }) => (
          <div key={k} className={`grid gap-1.5 ${k === "metres" ? "col-span-2" : ""}`}>
            <Label htmlFor={`rta-${k}`}>{label}</Label>
            <Input id={`rta-${k}`} inputMode="numeric" value={f[k]} required={k === "metres"} placeholder="0" onChange={(e) => setF({ ...f, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      <dl className="grid grid-cols-2 gap-2 rounded-md bg-muted p-2 text-sm" aria-live="polite">
        <div><dt className="text-xs">10 % ÷ 2 à parcourir</dt><dd className="font-mono font-semibold">{c.metresCible.toLocaleString("fr-CA")} m = {km2(c.kmCible)} km</dd></div>
        <div><dt className="text-xs">Arrêts (10 %, sans BPCOM)</dt><dd className="font-mono font-semibold">{c.totalArrets}</dd></div>
      </dl>
      <div className="flex gap-2">
        <Button type="submit" disabled={!valide}>{initial ? "Enregistrer" : "Ajouter le RTA"}</Button>
        <Button type="button" variant="ghost" onClick={onFini}>Annuler</Button>
      </div>
    </form>
  );
}

export function PanneauSecteurs() {
  const rtas = useChronos((s) => s.rtas);
  const runs = useChronos((s) => s.rtaRuns);
  const maj = useChronos((s) => s.maj);
  const confirm = useConfirm();
  const [edition, setEdition] = useState<Rta | "nouveau" | null>(null);

  const supprimerRun = async (id: string) => {
    if (await confirm({ title: "Supprimer ce chrono ?", destructive: true, confirmLabel: "Supprimer" })) {
      maj((d) => ({ ...d, rtaRuns: d.rtaRuns.filter((r) => r.id !== id) }));
    }
  };
  const supprimerRta = async (r: Rta) => {
    if (await confirm({ title: `Supprimer le RTA ${r.code} ?`, description: "Ses chronos seront aussi supprimés.", destructive: true, confirmLabel: "Supprimer" })) {
      maj((d) => ({ ...d, rtas: d.rtas.filter((x) => x.id !== r.id), rtaRuns: d.rtaRuns.filter((x) => x.rtaId !== r.id) }));
    }
  };

  return (
    <section aria-labelledby="secteurs-titre" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 id="secteurs-titre" className="text-lg font-semibold">Secteurs (RTA) <span className="text-sm font-normal text-muted-foreground">({rtas.length})</span></h2>
        {edition === null && <Button size="sm" onClick={() => setEdition("nouveau")}><Plus aria-hidden="true" /> Ajouter</Button>}
      </div>
      {edition !== null && <Formulaire key={edition === "nouveau" ? "n" : edition.id} initial={edition === "nouveau" ? null : edition} onFini={() => setEdition(null)} />}
      {!rtas.length && edition === null && <EmptyState icon={Flag} title="Aucun RTA" />}
      <ul className="flex flex-col gap-3">
        {rtas.map((r) => {
          const c = calculRta(r);
          const rs = runs.filter((x) => x.rtaId === r.id);
          return (
            <li key={r.id} className="rounded-lg border bg-card p-3">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <h3 className="font-mono text-lg font-semibold">{r.code}</h3>
                  <p className="text-xs text-muted-foreground">{r.metres.toLocaleString("fr-CA")} m GéoRoute</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Modifier ${r.code}`} onClick={() => setEdition(r)}><Pencil aria-hidden="true" /></Button>
                <Button variant="ghost" size="icon" aria-label={`Supprimer ${r.code}`} onClick={() => supprimerRta(r)}><Trash2 aria-hidden="true" /></Button>
              </div>
              <table className="mt-2 w-full text-sm">
                <caption className="sr-only">Calcul du 10 % pour {r.code}</caption>
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th scope="col" className="font-medium">Élément</th>
                    <th scope="col" className="text-right font-medium">Total</th>
                    <th scope="col" className="text-right font-medium">10 %</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  <tr className="border-t"><th scope="row" className="py-1 text-left font-sans font-normal">Distance</th><td className="text-right">{r.metres.toLocaleString("fr-CA")} m</td><td className="text-right font-semibold">{km2(c.kmCible)} km</td></tr>
                  <tr className="border-t"><th scope="row" className="py-1 text-left font-sans font-normal">Boîtes à relais</th><td className="text-right">{r.relais}</td><td className="text-right">{c.arrets.relais}</td></tr>
                  <tr className="border-t"><th scope="row" className="py-1 text-left font-sans font-normal">SLB</th><td className="text-right">{r.slb}</td><td className="text-right">{c.arrets.slb}</td></tr>
                  <tr className="border-t"><th scope="row" className="py-1 text-left font-sans font-normal">BPCOM <span className="text-xs text-muted-foreground">(non compté)</span></th><td className="text-right">{r.bpcom}</td><td className="text-right text-muted-foreground">—</td></tr>
                  <tr className="border-t"><th scope="row" className="py-1 text-left font-sans font-normal">PickUp client</th><td className="text-right">{r.pickup}</td><td className="text-right">{c.arrets.pickup}</td></tr>
                  <tr className="border-t"><th scope="row" className="py-1 text-left font-sans font-semibold">Total arrêts</th><td /><td className="text-right font-semibold">{c.totalArrets}</td></tr>
                </tbody>
              </table>
              <h4 className="mt-3 text-sm font-medium">Chronos ({rs.length})</h4>
              {!rs.length && <p className="text-xs text-muted-foreground">Aucun chrono.</p>}
              <ul className="mt-1 flex flex-col gap-1">
                {rs.map((x) => (
                  <li key={x.id} className="rounded-md border p-2 text-xs">
                    <Collapsible>
                      <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                          <p>{dateFr(x.debut)} · {heureFr(x.debut)}–{heureFr(x.fin)}</p>
                          <p className="font-mono">
                            {duree(x.dureeSec)} · {km2(x.kmParcourus)} km · {v1(vitesse(x.kmParcourus, x.dureeSec))} km/h · {x.avecArrets ? `${x.arretsPrevus} arrêts` : "sans arrêts"}
                            {x.arretAuto ? " · arrêt auto" : ""}
                          </p>
                        </div>
                        {x.trace.length > 1 && (
                          <CollapsibleTrigger asChild>
                            <Button variant="ghost" size="sm" className="group">
                              Trajet <ChevronDown className="transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
                            </Button>
                          </CollapsibleTrigger>
                        )}
                        <Button variant="ghost" size="icon" className="size-8" aria-label={`Supprimer le chrono du ${dateFr(x.debut)} à ${heureFr(x.debut)}`} onClick={() => supprimerRun(x.id)}>
                          <Trash2 aria-hidden="true" />
                        </Button>
                      </div>
                      <CollapsibleContent className="mt-2">
                        <Trace points={x.trace} titre={`Trajet ${r.code} du ${dateFr(x.debut)}`} />
                      </CollapsibleContent>
                    </Collapsible>
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
