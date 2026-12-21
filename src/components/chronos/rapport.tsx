import { useMemo, useState } from "react";
import { Copy, Mail, Printer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { lienTrajet } from "@/lib/google";
import {
  calculRta, dateFr, duree, heureFr, km2, libelleSens, momentSens,
  useChronos, v1, vitesse, type Sens,
} from "@/lib/chronos";
import { ChoixBureau } from "./bureaux";
import { BadgeMoment, moyenneArtere } from "./arteres";
import { TraceAuto as Trace } from "./carte-google";

const jourCle = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Convertit les heures longues en HH:MM:SS sans changer les valeurs stockees.
const heureCourte = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? heureFr(iso) : d.toLocaleTimeString("fr-CA", { hour12: false, hour: "2-digit", minute: "2-digit", second: "2-digit" });
};

function Mesure({ nom, valeur }: { nom: string; valeur: string }) {
  return <div className="min-w-0 rounded-lg border border-border bg-muted/40 p-3">
    <dt className="text-xs text-muted-foreground">{nom}</dt>
    <dd className="mt-1 break-words text-base font-semibold tabular-nums">{valeur}</dd>
  </div>;
}

export function PanneauRapport() {
  const p = useChronos((s) => s.parametres);
  const arteres = useChronos((s) => s.arteres);
  const aRuns = useChronos((s) => s.arteresRuns);
  const rtas = useChronos((s) => s.rtas);
  const sRuns = useChronos((s) => s.rtaRuns);
  const [jour, setJour] = useState("tous");
  const [avecTrajet, setAvecTrajet] = useState(true);

  const jours = useMemo(() => Array.from(new Set([...aRuns, ...sRuns].map((r) => jourCle(r.debut)))).sort().reverse(), [aRuns, sRuns]);
  const garder = (iso: string) => jour === "tous" || jourCle(iso) === jour;
  const aR = aRuns.filter((r) => garder(r.debut));
  const sR = sRuns.filter((r) => garder(r.debut));
  const arteresAvec = arteres.filter((a) => aR.some((r) => r.artereId === a.id));
  const rtasAvec = rtas.filter((t) => sR.some((r) => r.rtaId === t.id));
  const agents = [p.agent1, p.agent2].filter((x) => x.trim()).join(" et ") || "—";
  const periode = jour === "tous" ? "Toutes les dates" : jour;

  const texte = () => {
    const l: string[] = [
      "RAPPORT DES CHRONOS", "CHRONOS SUR ROUTES", "",
      `Bureau : ${p.bureau || "—"}`, `Dépôt : ${p.depot || "—"}`,
      `Agents : ${agents}`, `Période : ${periode}`, "",
      "ARTÈRES PRINCIPALES", "===================", "",
    ];
    for (const a of arteresAvec) {
      const rs = aR.filter((r) => r.artereId === a.id);
      l.push(`${a.rue} (${a.interA} ↔ ${a.interB})`);
      for (const s of ["AB", "BA"] as Sens[]) {
        for (const r of rs.filter((x) => x.sens === s)) {
          l.push("", `${momentSens(a, s) ? `[${momentSens(a, s)}] ` : ""}${libelleSens(a, s)}`,
            `  Date       : ${dateFr(r.debut)}`,
            `  Début      : ${heureCourte(r.debut)}`,
            `  Fin        : ${heureCourte(r.fin)}`,
            `  Distance   : ${km2(r.km)} km`,
            `  Durée      : ${duree(r.dureeSec)}`,
            `  Vitesse    : ${v1(vitesse(r.km, r.dureeSec))} km/h`);
        }
      }
      const m = moyenneArtere(rs);
      if (m) l.push("", `MOYENNE (${m.deuxSens ? "2 sens" : "1 sens"})`, `  Distance   : ${km2(m.km)} km`, `  Durée      : ${duree(m.sec)}`, `  Vitesse    : ${v1(m.kmh)} km/h`);
      l.push("", "----------------------------------------", "");
    }
    if (!arteresAvec.length) l.push("Aucun chrono d'artère.", "");
    l.push("SECTEURS (RTA)", "==============", "");
    for (const t of rtasAvec) {
      const c = calculRta(t);
      l.push(`RTA ${t.code}`, `  GéoRoute       : ${t.metres.toLocaleString("fr-CA")} m`,
        `  Distance cible : ${c.metresCible.toLocaleString("fr-CA")} m (${km2(c.kmCible)} km)`,
        `  Relais         : ${t.relais} (cible : ${c.arrets.relais})`,
        `  SLB            : ${t.slb} (cible : ${c.arrets.slb})`,
        `  PickUp         : ${t.pickup} (cible : ${c.arrets.pickup})`,
        `  Arrêts 10 %    : ${c.totalArrets}`);
      for (const r of sR.filter((x) => x.rtaId === t.id)) {
        l.push("", `  Date       : ${dateFr(r.debut)}`, `  Début      : ${heureCourte(r.debut)}`,
          `  Fin        : ${heureCourte(r.fin)}`,
          `  Arrêts     : ${r.avecArrets ? r.arretsPrevus : "sans"}`,
          `  Distance   : ${km2(r.kmParcourus)} km`,
          `  Durée      : ${duree(r.dureeSec)}`,
          `  Vitesse    : ${v1(vitesse(r.kmParcourus, r.dureeSec))} km/h`);
        if (avecTrajet && r.trace.length > 1) l.push("  Trajet Google Maps :", lienTrajet(r.trace));
      }
      l.push("", "----------------------------------------", "");
    }
    if (!rtasAvec.length) l.push("Aucun chrono de secteur.");
    return l.join("\n");
  };
  const sujet = `Chronos sur Routes — ${p.bureau} ${p.depot} — ${periode}`;
  const mailto = () => `mailto:?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(texte())}`;
  const copier = async () => {
    try { await navigator.clipboard.writeText(texte()); toast.success("Rapport copié — collez-le dans un courriel"); }
    catch { toast.error("Copie impossible dans ce navigateur"); }
  };

  return <section aria-labelledby="rapport-titre" className="flex min-w-0 flex-col gap-4">
    <h2 id="rapport-titre" className="text-lg font-semibold print:hidden">Rapport</h2>
    <div className="grid gap-3 rounded-lg border p-3 print:hidden" data-pdf-exclude>
      <ChoixBureau id="rapport-bureau" label="Bureau" />
      <div className="grid gap-1.5"><Label htmlFor="rapport-jour">Date des chronos</Label>
        <NativeSelect id="rapport-jour" value={jour} onChange={(e) => setJour(e.target.value)}>
          <NativeSelectOption value="tous">Toutes les dates</NativeSelectOption>
          {jours.map((j) => <NativeSelectOption key={j} value={j}>{j}</NativeSelectOption>)}
        </NativeSelect>
      </div>
      <div className="flex items-center justify-between gap-3"><Label htmlFor="rapport-trajet">Inclure le trajet parcouru (secteurs)</Label><Switch id="rapport-trajet" checked={avecTrajet} onCheckedChange={setAvecTrajet} /></div>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" onClick={() => window.print()}><Printer aria-hidden="true" /> Imprimer</Button>
        <Button asChild><a href={mailto()}><Mail aria-hidden="true" /> Courriel</a></Button>
        <Button variant="outline" className="col-span-2" onClick={copier}><Copy aria-hidden="true" /> Copier le texte</Button>
      </div>
    </div>

    <div className="min-w-0 space-y-6 bg-background p-1 text-sm print:bg-white print:text-black">
      <header className="border-b-2 border-primary pb-3 print:border-red-800">
        <p className="text-xs font-semibold uppercase tracking-wider">Postes Canada · Mesure des itinéraires</p>
        <h3 className="mt-1 text-xl font-bold">Rapport des chronos</h3>
        <dl className="mt-3 grid grid-cols-1 gap-1 sm:grid-cols-2 print:grid-cols-2">
          <div><dt className="inline text-muted-foreground print:text-gray-600">Bureau : </dt><dd className="inline font-semibold">{p.bureau || "—"}</dd></div>
          <div><dt className="inline text-muted-foreground print:text-gray-600">Dépôt : </dt><dd className="inline font-semibold">{p.depot || "—"}</dd></div>
          <div><dt className="inline text-muted-foreground print:text-gray-600">Agents : </dt><dd className="inline">{agents}</dd></div>
          <div><dt className="inline text-muted-foreground print:text-gray-600">Période : </dt><dd className="inline">{periode}</dd></div>
        </dl>
      </header>

      <section aria-labelledby="r-art" className="space-y-3">
        <h4 id="r-art" className="text-lg font-bold text-primary print:text-red-800">Artères principales</h4>
        {!arteresAvec.length && <p>Aucun chrono d'artère pour cette période.</p>}
        {arteresAvec.map((a) => {
          const rs = aR.filter((r) => r.artereId === a.id);
          const m = moyenneArtere(rs);
          return <div key={a.id} className="space-y-3 rounded-xl border p-3 print:mb-4 print:rounded-none print:border-gray-300 print:p-2">
            <h5 className="break-words font-semibold">{a.rue} <span className="font-normal text-muted-foreground print:text-gray-600">({a.interA} ↔ {a.interB})</span></h5>
            <div className="space-y-3 md:hidden print:hidden">
              {(["AB", "BA"] as Sens[]).flatMap((s) => rs.filter((r) => r.sens === s).map((r) =>
                <article key={r.id} className="rounded-xl border bg-card p-3 shadow-sm">
                  <div className="flex flex-wrap items-center gap-2"><BadgeMoment moment={momentSens(a, s)} /><strong className="min-w-0 break-words">{libelleSens(a, s)}</strong></div>
                  <p className="mt-2 text-xs text-muted-foreground">{dateFr(r.debut)}</p>
                  <dl className="mt-3 grid grid-cols-2 gap-2">
                    <Mesure nom="Début" valeur={heureCourte(r.debut)} /><Mesure nom="Fin" valeur={heureCourte(r.fin)} />
                    <Mesure nom="Distance" valeur={`${km2(r.km)} km`} /><Mesure nom="Durée" valeur={duree(r.dureeSec)} />
                  </dl>
                  <div className="mt-3 rounded-lg bg-emerald-900/15 p-3 dark:bg-emerald-400/15"><span className="text-xs">Vitesse moyenne</span><p className="mt-1 text-xl font-bold tabular-nums">{v1(vitesse(r.km, r.dureeSec))} km/h</p></div>
                </article>
              ))}
              {m && <div className="rounded-lg border border-emerald-600/40 bg-emerald-900/10 p-3 dark:bg-emerald-400/10"><strong>Moyenne {m.deuxSens ? "des 2 sens" : "(1 sens)"}</strong><dl className="mt-2 grid grid-cols-2 gap-2"><Mesure nom="Distance" valeur={`${km2(m.km)} km`} /><Mesure nom="Durée" valeur={duree(m.sec)} /><div className="col-span-2"><Mesure nom="Vitesse" valeur={`${v1(m.kmh)} km/h`} /></div></dl></div>}
            </div>
            <table className="hidden w-full table-fixed border-collapse text-xs md:table print:table print:text-[9pt]">
              <thead><tr className="border-b border-gray-400 text-left"><th className="w-[28%] p-1">Sens</th><th className="w-[13%] p-1">Date</th><th className="w-[12%] p-1">Début</th><th className="w-[12%] p-1">Fin</th><th className="w-[12%] p-1 text-right">km</th><th className="w-[12%] p-1 text-right">Temps</th><th className="w-[11%] p-1 text-right">km/h</th></tr></thead>
              <tbody>{(["AB", "BA"] as Sens[]).flatMap((s) => rs.filter((r) => r.sens === s).map((r) =>
                <tr key={r.id} className="border-b align-top"><td className="break-words p-1"><BadgeMoment moment={momentSens(a, s)} /> {libelleSens(a, s)}</td><td className="p-1">{dateFr(r.debut)}</td><td className="p-1 tabular-nums">{heureCourte(r.debut)}</td><td className="p-1 tabular-nums">{heureCourte(r.fin)}</td><td className="p-1 text-right">{km2(r.km)}</td><td className="p-1 text-right">{duree(r.dureeSec)}</td><td className="p-1 text-right">{v1(vitesse(r.km, r.dureeSec))}</td></tr>
              ))}{m && <tr className="bg-muted/50 font-semibold print:bg-gray-100"><th colSpan={4} className="p-1 text-left">Moyenne {m.deuxSens ? "des 2 sens" : "(1 sens)"}</th><td className="p-1 text-right">{km2(m.km)}</td><td className="p-1 text-right">{duree(m.sec)}</td><td className="p-1 text-right">{v1(m.kmh)}</td></tr>}</tbody>
            </table>
          </div>;
        })}
      </section>

      <section aria-labelledby="r-sec" className="space-y-3">
        <h4 id="r-sec" className="text-lg font-bold text-primary print:text-red-800">Secteurs (RTA)</h4>
        {!rtasAvec.length && <p>Aucun chrono de secteur pour cette période.</p>}
        {rtasAvec.map((t) => {
          const c = calculRta(t);
          const rs = sR.filter((r) => r.rtaId === t.id);
          return <div key={t.id} className="space-y-3 rounded-xl border p-3 print:mb-4 print:rounded-none print:border-gray-300 print:p-2">
            <h5 className="text-base font-bold">RTA {t.code}</h5>
            <div className="grid grid-cols-2 gap-2 md:hidden print:hidden">
              <Mesure nom="GéoRoute" valeur={`${t.metres.toLocaleString("fr-CA")} m`} /><Mesure nom="Distance cible" valeur={`${km2(c.kmCible)} km`} />
              <Mesure nom="Relais (cible)" valeur={`${t.relais} (${c.arrets.relais})`} /><Mesure nom="SLB (cible)" valeur={`${t.slb} (${c.arrets.slb})`} />
              <Mesure nom="PickUp (cible)" valeur={`${t.pickup} (${c.arrets.pickup})`} /><Mesure nom="Arrêts 10 %" valeur={String(c.totalArrets)} />
            </div>
            <table className="hidden w-full table-fixed border-collapse text-xs md:table print:table print:text-[9pt]"><thead><tr className="border-b text-left"><th className="w-[32%] p-1">Données</th><th className="w-[26%] p-1 text-right">Mètres</th><th className="w-[14%] p-1 text-right">Relais</th><th className="w-[14%] p-1 text-right">SLB</th><th className="w-[14%] p-1 text-right">PickUp</th></tr></thead><tbody><tr className="border-b"><th className="p-1 text-left font-normal">Total</th><td className="p-1 text-right">{t.metres.toLocaleString("fr-CA")}</td><td className="p-1 text-right">{t.relais}</td><td className="p-1 text-right">{t.slb}</td><td className="p-1 text-right">{t.pickup}</td></tr><tr><th className="p-1 text-left font-normal">Cible (10 %, distance ÷ 2)</th><td className="p-1 text-right">{c.metresCible.toLocaleString("fr-CA")} ({km2(c.kmCible)} km)</td><td className="p-1 text-right">{c.arrets.relais}</td><td className="p-1 text-right">{c.arrets.slb}</td><td className="p-1 text-right">{c.arrets.pickup}</td></tr></tbody></table>
            <div className="space-y-3 md:hidden print:hidden">{rs.map((r) => <article key={r.id} className="rounded-xl border bg-card p-3"><p className="text-sm font-semibold">{dateFr(r.debut)}</p><dl className="mt-3 grid grid-cols-2 gap-2"><Mesure nom="Début" valeur={heureCourte(r.debut)} /><Mesure nom="Fin" valeur={heureCourte(r.fin)} /><Mesure nom="Arrêts" valeur={r.avecArrets ? String(r.arretsPrevus) : "Sans"} /><Mesure nom="Distance" valeur={`${km2(r.kmParcourus)} km`} /><Mesure nom="Durée" valeur={duree(r.dureeSec)} /><Mesure nom="Vitesse" valeur={`${v1(vitesse(r.kmParcourus, r.dureeSec))} km/h`} /></dl></article>)}</div>
            <table className="hidden w-full table-fixed border-collapse text-xs md:table print:table print:text-[9pt]"><thead><tr className="border-b text-left"><th className="w-[15%] p-1">Date</th><th className="w-[15%] p-1">Début</th><th className="w-[15%] p-1">Fin</th><th className="w-[13%] p-1">Arrêts</th><th className="w-[14%] p-1 text-right">km</th><th className="w-[14%] p-1 text-right">Temps</th><th className="w-[14%] p-1 text-right">km/h</th></tr></thead><tbody>{rs.map((r) => <tr key={r.id} className="border-b"><td className="p-1">{dateFr(r.debut)}</td><td className="p-1">{heureCourte(r.debut)}</td><td className="p-1">{heureCourte(r.fin)}</td><td className="p-1">{r.avecArrets ? r.arretsPrevus : "sans"}</td><td className="p-1 text-right">{km2(r.kmParcourus)}</td><td className="p-1 text-right">{duree(r.dureeSec)}</td><td className="p-1 text-right">{v1(vitesse(r.kmParcourus, r.dureeSec))}</td></tr>)}</tbody></table>
            {avecTrajet && <div className="grid gap-3 sm:grid-cols-2">{rs.filter((r) => r.trace.length > 1).map((r) => <div key={r.id} className="break-inside-avoid"><Trace points={r.trace} titre={`${t.code} — ${dateFr(r.debut)} ${heureFr(r.debut)}`} /></div>)}</div>}
          </div>;
        })}
      </section>
    </div>
  </section>;
}
