import { useMemo, useState } from "react";
import { Copy, Mail, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { lienTrajet } from "@/lib/google";
import {
  calculRta,
  dateFr,
  duree,
  heureFr,
  km2,
  libelleSens,
  momentSens,
  useChronos,
  v1,
  vitesse,
  type Sens,
} from "@/lib/chronos";
import { ChoixBureau } from "./bureaux";
import { BadgeMoment, moyenneArtere } from "./arteres";
import { TraceAuto as Trace } from "./carte-google";

const jourCle = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function PanneauRapport() {
  const p = useChronos((s) => s.parametres);
  const arteres = useChronos((s) => s.arteres);
  const aRuns = useChronos((s) => s.arteresRuns);
  const rtas = useChronos((s) => s.rtas);
  const sRuns = useChronos((s) => s.rtaRuns);
  const [jour, setJour] = useState("tous");
  const [avecTrajet, setAvecTrajet] = useState(true);
  
  const jours = useMemo(
    () => Array.from(new Set([...aRuns, ...sRuns].map((r) => jourCle(r.debut)))).sort().reverse(),
    [aRuns, sRuns],
  );
  const garder = (iso: string) => jour === "tous" || jourCle(iso) === jour;
  const aR = aRuns.filter((r) => garder(r.debut));
  const sR = sRuns.filter((r) => garder(r.debut));
  const arteresAvec = arteres.filter((a) => aR.some((r) => r.artereId === a.id));
  const rtasAvec = rtas.filter((t) => sR.some((r) => r.rtaId === t.id));
  const agents = [p.agent1, p.agent2].filter((x) => x.trim()).join(" et ") || "—";
  const periode = jour === "tous" ? "Toutes les dates" : jour;

  const texte = () => {
    const l: string[] = [];
    l.push("RAPPORT — CHRONOS SUR ROUTES");
    l.push(`Bureau : ${p.bureau || "—"}   Dépôt : ${p.depot || "—"}`);
    l.push(`Agents : ${agents}`);
    l.push(`Période : ${periode}`);
    l.push("");
    l.push("=== ARTÈRES PRINCIPALES ===");
    for (const a of arteresAvec) {
      const rs = aR.filter((r) => r.artereId === a.id);
      l.push(`${a.rue} (${a.interA} ↔ ${a.interB})`);
      for (const s of ["AB", "BA"] as Sens[]) {
        for (const r of rs.filter((x) => x.sens === s)) {
          l.push(`  ${momentSens(a, s) ? `[${momentSens(a, s)}] ` : ""}${libelleSens(a, s)} | ${dateFr(r.debut)} ${heureFr(r.debut)}-${heureFr(r.fin)} | ${km2(r.km)} km | ${duree(r.dureeSec)} | ${v1(vitesse(r.km, r.dureeSec))} km/h`);
        }
      }
      const m = moyenneArtere(rs);
      if (m) l.push(`  MOYENNE ${m.deuxSens ? "2 sens" : "1 sens"} : ${duree(m.sec)} | ${v1(m.kmh)} km/h`);
      l.push("");
    }
    if (!arteresAvec.length) l.push("Aucun chrono d'artère.", "");
    l.push("=== SECTEURS (RTA) ===");
    for (const t of rtasAvec) {
      const c = calculRta(t);
      l.push(`RTA ${t.code} — ${t.metres} m GéoRoute → ${km2(c.kmCible)} km à parcourir`);
      l.push(`  Relais ${t.relais} (${c.arrets.relais}) | SLB ${t.slb} (${c.arrets.slb}) | PickUp ${t.pickup} (${c.arrets.pickup}) | Arrêts 10 % : ${c.totalArrets}`);
      for (const r of sR.filter((x) => x.rtaId === t.id)) {
        l.push(`  ${dateFr(r.debut)} ${heureFr(r.debut)}-${heureFr(r.fin)} | ${r.avecArrets ? `avec ${r.arretsPrevus} arrêts` : "sans arrêts"} | ${km2(r.kmParcourus)} km | ${duree(r.dureeSec)} | ${v1(vitesse(r.kmParcourus, r.dureeSec))} km/h`);
        if (avecTrajet && r.trace.length > 1) l.push(`    Trajet : ${lienTrajet(r.trace)}`);
      }
      l.push("");
    }
    if (!rtasAvec.length) l.push("Aucun chrono de secteur.");
    return l.join("\n");
  };

  const sujet = `Chronos sur Routes — ${p.bureau} ${p.depot} — ${periode}`;
  const mailto = () => `mailto:?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte())}`;
  const copier = async () => {
    try {
      await navigator.clipboard.writeText(texte());
      toast.success("Rapport copié — collez-le dans un courriel");
    } catch {
      toast.error("Copie impossible dans ce navigateur");
    }
  };

  return (
    <section aria-labelledby="rapport-titre" className="flex flex-col gap-4">
      <h2 id="rapport-titre" className="text-lg font-semibold print:hidden">Rapport</h2>
      <div className="grid gap-3 rounded-lg border p-3 print:hidden" data-pdf-exclude>
        <ChoixBureau id="rapport-bureau" label="Bureau" />
        <div className="grid gap-1.5">
          <Label htmlFor="rapport-jour">Date des chronos</Label>
          <NativeSelect id="rapport-jour" value={jour} onChange={(e) => setJour(e.target.value)}>
            <NativeSelectOption value="tous">Toutes les dates</NativeSelectOption>
            {jours.map((j) => <NativeSelectOption key={j} value={j}>{j}</NativeSelectOption>)}
          </NativeSelect>
        </div>
        <div className="flex items-center justify-between">
          <Label htmlFor="rapport-trajet">Inclure le trajet parcouru (secteurs)</Label>
          <Switch id="rapport-trajet" checked={avecTrajet} onCheckedChange={setAvecTrajet} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" /> Imprimer</Button>
          <Button asChild>
            <a href={mailto()}><Mail aria-hidden="true" /> Courriel</a>
          </Button>
          <Button variant="outline" className="col-span-2" onClick={copier}><Copy aria-hidden="true" /> Copier le texte</Button>
        </div>
      </div>

      <div className="flex flex-col gap-5 bg-background p-1 text-sm">
        <header className="border-b-2 border-foreground pb-2">
          <p className="text-xs font-semibold tracking-widest uppercase">Postes Canada · Mesure des itinéraires</p>
          <h3 className="text-xl font-bold">Rapport des chronos</h3>
          <dl className="mt-1 grid grid-cols-2 gap-x-4 text-sm">
            <div className="flex gap-1"><dt className="text-muted-foreground">Bureau :</dt><dd className="font-semibold">{p.bureau || "—"}</dd></div>
            <div className="flex gap-1"><dt className="text-muted-foreground">Dépôt :</dt><dd className="font-semibold">{p.depot || "—"}</dd></div>
            <div className="col-span-2 flex gap-1"><dt className="text-muted-foreground">Agents :</dt><dd>{agents}</dd></div>
            <div className="col-span-2 flex gap-1"><dt className="text-muted-foreground">Période :</dt><dd>{periode}</dd></div>
          </dl>
        </header>

        <section aria-labelledby="r-art">
          <h4 id="r-art" className="mb-2 text-base font-bold">Artères principales</h4>
          {!arteresAvec.length && <p className="text-muted-foreground">Aucun chrono d'artère pour cette période.</p>}
          {arteresAvec.map((a) => {
            const rs = aR.filter((r) => r.artereId === a.id);
            const m = moyenneArtere(rs);
            return (
              <div key={a.id} className="mb-3 break-inside-avoid">
                <p className="font-semibold">{a.rue} <span className="font-normal text-muted-foreground">({a.interA} ↔ {a.interB})</span></p>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left">
                      <th scope="col" className="py-1">Sens</th><th scope="col">Date</th><th scope="col">Début</th><th scope="col">Fin</th>
                      <th scope="col" className="text-right">km</th><th scope="col" className="text-right">Temps</th><th scope="col" className="text-right">km/h</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {(["AB", "BA"] as Sens[]).flatMap((s) =>
                      rs.filter((r) => r.sens === s).map((r) => (
                        <tr key={r.id} className="border-b">
                          <td className="py-1 font-sans"><span className="inline-flex flex-wrap items-center gap-1"><BadgeMoment moment={momentSens(a, s)} /> {libelleSens(a, s)}</span></td><td>{dateFr(r.debut)}</td><td>{heureFr(r.debut)}</td><td>{heureFr(r.fin)}</td>
                          <td className="text-right">{km2(r.km)}</td><td className="text-right">{duree(r.dureeSec)}</td><td className="text-right">{v1(vitesse(r.km, r.dureeSec))}</td>
                        </tr>
                      )),
                    )}
                    {m && (
                      <tr className="font-semibold">
                        <th scope="row" colSpan={4} className="py-1 text-left font-sans">Moyenne {m.deuxSens ? "des 2 sens" : "(1 sens)"}</th>
                        <td className="text-right">{km2(m.km)}</td><td className="text-right">{duree(m.sec)}</td><td className="text-right">{v1(m.kmh)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            );
          })}
        </section>

        <section aria-labelledby="r-sec">
          <h4 id="r-sec" className="mb-2 text-base font-bold">Secteurs (RTA)</h4>
          {!rtasAvec.length && <p className="text-muted-foreground">Aucun chrono de secteur pour cette période.</p>}
          {rtasAvec.map((t) => {
            const c = calculRta(t);
            const rs = sR.filter((r) => r.rtaId === t.id);
            return (
              <div key={t.id} className="mb-4 break-inside-avoid">
                <p className="font-semibold">RTA {t.code}</p>
                <table className="mb-1 w-full text-xs">
                  <thead>
                    <tr className="border-b text-left">
                      <th scope="col" className="py-1">Données</th><th scope="col" className="text-right">Mètres</th><th scope="col" className="text-right">Relais</th>
                      <th scope="col" className="text-right">SLB</th><th scope="col" className="text-right">PickUp</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    <tr className="border-b"><th scope="row" className="py-1 text-left font-sans font-normal">Total</th><td className="text-right">{t.metres.toLocaleString("fr-CA")}</td><td className="text-right">{t.relais}</td><td className="text-right">{t.slb}</td><td className="text-right">{t.pickup}</td></tr>
                    <tr><th scope="row" className="py-1 text-left font-sans font-normal">Cible (10 %, distance ÷ 2)</th><td className="text-right">{c.metresCible.toLocaleString("fr-CA")} ({km2(c.kmCible)} km)</td><td className="text-right">{c.arrets.relais}</td><td className="text-right">{c.arrets.slb}</td><td className="text-right">{c.arrets.pickup}</td></tr>
                  </tbody>
                </table>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b text-left">
                      <th scope="col" className="py-1">Date</th><th scope="col">Début</th><th scope="col">Fin</th><th scope="col">Arrêts</th>
                      <th scope="col" className="text-right">km</th><th scope="col" className="text-right">Temps</th><th scope="col" className="text-right">km/h</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {rs.map((r) => (
                      <tr key={r.id} className="border-b">
                        <td className="py-1">{dateFr(r.debut)}</td><td>{heureFr(r.debut)}</td><td>{heureFr(r.fin)}</td><td>{r.avecArrets ? r.arretsPrevus : "sans"}</td>
                        <td className="text-right">{km2(r.kmParcourus)}</td><td className="text-right">{duree(r.dureeSec)}</td><td className="text-right">{v1(vitesse(r.kmParcourus, r.dureeSec))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {avecTrajet && (
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {rs.filter((r) => r.trace.length > 1).map((r) => (
                      <Trace key={r.id} points={r.trace} titre={`${t.code} — ${dateFr(r.debut)} ${heureFr(r.debut)}`} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      </div>
    </section>
  );
}
