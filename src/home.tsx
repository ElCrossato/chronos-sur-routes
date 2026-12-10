import { useState, type FormEvent } from "react";
import { FileText, Flag, Route, Settings, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConfirm } from "@/hooks/use-confirm";
import { useChronos, type Parametres } from "@/lib/chronos";
import { PanneauChrono, useSuiviGps } from "@/components/chronos/chrono";
import { PanneauArteres } from "@/components/chronos/arteres";
import { PanneauSecteurs } from "@/components/chronos/secteurs";
import { PanneauRapport } from "@/components/chronos/rapport";
import { NoteStockage } from "@/components/chronos/visuels";

type Onglet = "chrono" | "arteres" | "secteurs" | "rapport" | "reglages";

const ONGLETS: { id: Onglet; label: string; icon: typeof Timer }[] = [
  { id: "chrono", label: "Chrono", icon: Timer },
  { id: "arteres", label: "Artères", icon: Route },
  { id: "secteurs", label: "Secteurs", icon: Flag },
  { id: "rapport", label: "Rapport", icon: FileText },
  { id: "reglages", label: "Bureau", icon: Settings },
];

function PanneauReglages() {
  const p = useChronos((s) => s.parametres);
  const maj = useChronos((s) => s.maj);
  const confirm = useConfirm();
  const [f, setF] = useState<Parametres>(p);
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    maj((d) => ({ ...d, parametres: { ...f, bureau: f.bureau.trim().toUpperCase() } }));
    toast.success("Informations enregistrées");
  };
  const champ = (k: keyof Parametres, label: string, ph: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`p-${k}`}>{label}</Label>
      <Input id={`p-${k}`} value={f[k]} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <section aria-labelledby="reglages-titre" className="flex flex-col gap-4">
      <h2 id="reglages-titre" className="text-lg font-semibold">Bureau et équipe</h2>
      <form onSubmit={soumettre} className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          {champ("bureau", "Bureau", "B145")}
          {champ("depot", "Dépôt", "Aéroport 1")}
        </div>
        {champ("ville", "Ville (pour Google Maps)", "Longueuil")}
        {champ("agent1", "Agent 1", "Nom de l'agent")}
        {champ("agent2", "Agent 2 (facultatif)", "Nom de l'agent")}
        <Button type="submit" className="w-fit">Enregistrer</Button>
      </form>
      <div className="mt-4 border-t pt-4">
        <Button
          variant="outline"
          className="border-red-700 text-red-800 dark:text-red-300"
          onClick={async () => {
            if (
              await confirm({
                title: "Effacer toutes les données ?",
                description: "Les artères, RTA et tous les chronos seront supprimés de ce navigateur.",
                destructive: true,
                confirmLabel: "Tout effacer",
              })
            ) {
              maj((d) => ({ ...d, arteres: [], arteresRuns: [], rtas: [], rtaRuns: [], session: null }));
              toast.success("Données effacées");
            }
          }}
        >
          Effacer artères, RTA et chronos
        </Button>
      </div>
    </section>
  );
}

export function HomePage() {
  const gps = useSuiviGps();
  const enCours = useChronos((s) => s.session !== null);
  const [onglet, setOnglet] = useState<Onglet>("chrono");
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col">
      <div id="contenu" tabIndex={-1} className="flex-1 px-4 pt-4 pb-28 focus:outline-none print:pb-0">
        {onglet === "chrono" && <PanneauChrono gps={gps} />}
        {onglet === "arteres" && <PanneauArteres />}
        {onglet === "secteurs" && <PanneauSecteurs />}
        {onglet === "rapport" && <PanneauRapport />}
        {onglet === "reglages" && <PanneauReglages />}
        <div className="mt-6 print:hidden">
          <NoteStockage />
        </div>
      </div>
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur print:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {ONGLETS.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <button
                type="button"
                aria-current={onglet === id ? "page" : undefined}
                onClick={() => setOnglet(id)}
                className="relative flex min-h-14 w-full flex-col items-center justify-center gap-0.5 text-xs text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring aria-[current=page]:font-semibold aria-[current=page]:text-primary"
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
                {id === "chrono" && enCours && (
                  <><span className="absolute top-2 right-[30%] size-2 rounded-full bg-red-700" aria-hidden="true" /><span className="sr-only"> (chrono en cours)</span></>
                )}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
