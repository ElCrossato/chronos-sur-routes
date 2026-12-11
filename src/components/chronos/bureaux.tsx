import { useState, type FormEvent } from "react";
import { Building2, Check, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { useConfirm } from "@/hooks/use-confirm";
import { nomBureau, useChronos, type Parametres } from "@/lib/chronos";

const VIDE: Parametres = { bureau: "", depot: "", ville: "", agent1: "", agent2: "" };

/** Liste déroulante pour choisir le bureau de travail. */
export function ChoixBureau({ id = "choix-bureau", label = "Bureau de travail" }: { id?: string; label?: string }) {
  const bureaux = useChronos((s) => s.bureaux);
  const actifId = useChronos((s) => s.actifId);
  const choisir = useChronos((s) => s.choisirBureau);
  const enCours = useChronos((s) => s.session !== null);
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <NativeSelect id={id} value={actifId} disabled={enCours} onChange={(e) => choisir(e.target.value)}>
        {bureaux.map((b) => (
          <NativeSelectOption key={b.id} value={b.id}>
            {nomBureau(b.parametres)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {enCours && <p className="text-xs text-muted-foreground">Terminez le chrono en cours avant de changer de bureau.</p>}
    </div>
  );
}

function FormBureau({ initial, titre, onEnregistrer, onAnnuler }: { initial: Parametres; titre: string; onEnregistrer: (p: Parametres) => void; onAnnuler?: () => void }) {
  const [f, setF] = useState<Parametres>(initial);
  const valide = f.bureau.trim() !== "";
  const soumettre = (e: FormEvent) => {
    e.preventDefault();
    if (!valide) return;
    onEnregistrer({ ...f, bureau: f.bureau.trim().toUpperCase(), depot: f.depot.trim(), ville: f.ville.trim(), agent1: f.agent1.trim(), agent2: f.agent2.trim() });
  };
  const champ = (k: keyof Parametres, label: string, ph: string) => (
    <div className="grid gap-1.5">
      <Label htmlFor={`${titre}-${k}`}>{label}</Label>
      <Input id={`${titre}-${k}`} value={f[k]} required={k === "bureau"} placeholder={ph} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <form onSubmit={soumettre} className="flex flex-col gap-3 rounded-lg border p-3" aria-label={titre}>
      <div className="grid grid-cols-2 gap-2">
        {champ("bureau", "Bureau", "B145")}
        {champ("depot", "Dépôt", "Aéroport 1")}
      </div>
      {champ("ville", "Ville (pour Google Maps)", "Longueuil")}
      {champ("agent1", "Agent 1", "Nom de l'agent")}
      {champ("agent2", "Agent 2 (facultatif)", "Nom de l'agent")}
      <div className="flex gap-2">
        <Button type="submit" disabled={!valide}>Enregistrer</Button>
        {onAnnuler && <Button type="button" variant="outline" onClick={onAnnuler}>Annuler</Button>}
      </div>
    </form>
  );
}

export function PanneauBureaux() {
  const bureaux = useChronos((s) => s.bureaux);
  const actifId = useChronos((s) => s.actifId);
  const parametres = useChronos((s) => s.parametres);
  const enCours = useChronos((s) => s.session !== null);
  const maj = useChronos((s) => s.maj);
  const ajouter = useChronos((s) => s.ajouterBureau);
  const choisir = useChronos((s) => s.choisirBureau);
  const supprimer = useChronos((s) => s.supprimerBureau);
  const confirm = useConfirm();
  const [mode, setMode] = useState<"liste" | "nouveau" | "modifier">("liste");

  const retirer = async (id: string) => {
    const b = bureaux.find((x) => x.id === id);
    if (!b) return;
    const ok = await confirm({
      title: `Retirer le bureau ${nomBureau(b.parametres)} ?`,
      description: `Ses artères, RTA et ${b.nbChronos} chrono(s) seront supprimés de ce navigateur.`,
      destructive: true,
      confirmLabel: "Retirer le bureau",
    });
    if (ok) {
      supprimer(id);
      toast.success("Bureau retiré");
    }
  };

  return (
    <section aria-labelledby="bureaux-titre" className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <h2 id="bureaux-titre" className="flex-1 text-lg font-semibold">Bureaux</h2>
        {mode === "liste" && (
          <Button size="sm" onClick={() => setMode("nouveau")}>
            <Plus aria-hidden="true" /> Ajouter un bureau
          </Button>
        )}
      </div>

      {mode === "nouveau" && (
        <FormBureau
          titre="Nouveau bureau"
          initial={{ ...VIDE, agent1: parametres.agent1, agent2: parametres.agent2 }}
          onAnnuler={() => setMode("liste")}
          onEnregistrer={(p) => {
            ajouter(p);
            toast.success(enCours ? `Bureau ${p.bureau} ajouté` : `Bureau ${p.bureau} ajouté et sélectionné`);
            setMode("liste");
          }}
        />
      )}

      {mode === "modifier" && (
        <FormBureau
          key={actifId}
          titre="Modifier le bureau"
          initial={parametres}
          onAnnuler={() => setMode("liste")}
          onEnregistrer={(p) => {
            maj((d) => ({ ...d, parametres: p }));
            toast.success("Bureau modifié");
            setMode("liste");
          }}
        />
      )}

      {mode === "liste" && (
        <ul className="flex flex-col gap-2" aria-label="Liste des bureaux">
          {bureaux.map((b) => {
            const estActif = b.id === actifId;
            return (
              <li key={b.id} className={`rounded-lg border p-3 ${estActif ? "border-primary bg-accent/40" : "bg-card"}`}>
                <div className="flex items-start gap-2">
                  <Building2 className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold">
                      {nomBureau(b.parametres)}
                      {estActif && <span className="ml-2 rounded bg-primary px-1.5 py-0.5 text-xs font-medium text-primary-foreground">Actif</span>}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      {[b.parametres.ville, `${b.nbChronos} chrono(s)`].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  {estActif ? (
                    <Button variant="ghost" size="icon" aria-label={`Modifier ${nomBureau(b.parametres)}`} onClick={() => setMode("modifier")}>
                      <Pencil aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" disabled={enCours} onClick={() => { choisir(b.id); toast.success(`Bureau ${b.parametres.bureau} sélectionné`); }}>
                      <Check aria-hidden="true" /> Choisir
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Retirer ${nomBureau(b.parametres)}`}
                    disabled={bureaux.length <= 1 || (enCours && estActif)}
                    onClick={() => retirer(b.id)}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {mode === "liste" && (
        <p className="text-xs text-muted-foreground">
          Chaque bureau garde ses propres artères, RTA et chronos. Choisissez un bureau pour revoir ses anciens chronos dans les onglets Artères, Secteurs et Rapport.
          {bureaux.length <= 1 && " Il doit toujours rester au moins un bureau."}
        </p>
      )}
    </section>
  );
}
