import { useState } from "react";
import { Building2, FileText, Flag, Route, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/hooks/use-confirm";
import { useChronos } from "@/lib/chronos";
import { PanneauBureaux } from "@/components/chronos/bureaux";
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
  { id: "reglages", label: "Bureaux", icon: Building2 },
];

function PanneauReglages() {
  const maj = useChronos((s) => s.maj);
  const bureau = useChronos((s) => s.parametres.bureau);
  const enCours = useChronos((s) => s.session !== null);
  const confirm = useConfirm();
  return (
    <div className="flex flex-col gap-4">
      <PanneauBureaux />
      <div className="mt-4 border-t pt-4">
        <Button
          variant="outline"
          disabled={enCours}
          className="border-red-700 text-red-800 dark:text-red-300"
          onClick={async () => {
            if (
              await confirm({
                title: `Effacer les données du bureau ${bureau || ""} ?`,
                description: "Les artères, RTA et tous les chronos de ce bureau seront supprimés de ce navigateur. Les autres bureaux ne sont pas touchés.",
                destructive: true,
                confirmLabel: "Tout effacer",
              })
            ) {
              maj((d) => ({ ...d, arteres: [], arteresRuns: [], rtas: [], rtaRuns: [] }));
              toast.success("Données du bureau effacées");
            }
          }}
        >
          Effacer artères, RTA et chronos de ce bureau
        </Button>
      </div>
    </div>
  );
}

export function HomePage() {
  const gps = useSuiviGps();
  const enCours = useChronos((s) => s.session !== null);
  const actifId = useChronos((s) => s.actifId);
  const [onglet, setOnglet] = useState<Onglet>("chrono");
  return (
    <div className="mx-auto flex h-full w-full max-w-xl flex-col">
      <div id="contenu" tabIndex={-1} className="flex-1 px-4 pt-4 pb-28 focus:outline-none print:pb-0">
        {onglet === "chrono" && <PanneauChrono gps={gps} key={actifId} />}
        {onglet === "arteres" && <PanneauArteres key={actifId} />}
        {onglet === "secteurs" && <PanneauSecteurs key={actifId} />}
        {onglet === "rapport" && <PanneauRapport key={actifId} />}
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
