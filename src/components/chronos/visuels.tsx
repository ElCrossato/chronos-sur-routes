import { useId } from "react";
import { Info, TriangleAlert } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useChronos } from "@/lib/chronos";

/** Cadran de chronomètre : anneau des secondes + anneau de progression (distance). */
export function Cadran({
  temps,
  secondes,
  progression,
  legende,
  enPause,
}: {
  temps: string;
  secondes: number;
  progression: number | null;
  legende: string;
  enPause: boolean;
}) {
  const id = useId();
  const r1 = 88;
  const r2 = 74;
  const c1 = 2 * Math.PI * r1;
  const c2 = 2 * Math.PI * r2;
  const sec = (secondes % 60) / 60;
  const ticks = Array.from({ length: 60 }, (_, i) => i);
  return (
    <figure className="mx-auto w-full max-w-[18rem]">
      <svg viewBox="0 0 200 200" role="img" aria-labelledby={`${id}-t ${id}-d`} className="w-full">
        <title id={`${id}-t`}>Chronomètre</title>
        <desc id={`${id}-d`}>
          {`Temps écoulé ${temps}${progression !== null ? `, ${Math.round(progression * 100)} % de la distance` : ""}${enPause ? ", en pause" : ""}`}
        </desc>
        {ticks.map((i) => {
          const a = (i / 60) * 2 * Math.PI - Math.PI / 2;
          const long = i % 5 === 0;
          const ri = long ? 92 : 95;
          return (
            <line
              key={i}
              x1={100 + ri * Math.cos(a)}
              y1={100 + ri * Math.sin(a)}
              x2={100 + 99 * Math.cos(a)}
              y2={100 + 99 * Math.sin(a)}
              className="stroke-muted-foreground"
              strokeWidth={long ? 1.6 : 0.7}
            />
          );
        })}
        <circle cx="100" cy="100" r={r1} fill="none" className="stroke-border" strokeWidth="4" />
        <circle
          cx="100"
          cy="100"
          r={r1}
          fill="none"
          className="stroke-primary"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={`${c1 * sec} ${c1}`}
          transform="rotate(-90 100 100)"
        />
        {progression !== null && (
          <>
            <circle cx="100" cy="100" r={r2} fill="none" className="stroke-muted" strokeWidth="10" />
            <circle
              cx="100"
              cy="100"
              r={r2}
              fill="none"
              className="stroke-emerald-700 dark:stroke-emerald-400"
              strokeWidth="10"
              strokeDasharray={`${c2 * Math.min(1, progression)} ${c2}`}
              transform="rotate(-90 100 100)"
            />
          </>
        )}
        <text x="100" y="104" textAnchor="middle" className="fill-foreground font-mono" fontSize="30" fontWeight="600">
          {temps}
        </text>
        <text x="100" y="128" textAnchor="middle" className="fill-muted-foreground" fontSize="10">
          {enPause ? "EN PAUSE" : legende}
        </text>
      </svg>
    </figure>
  );
}

/** Trajet GPS projeté en SVG (aucune tuile externe). */
export function Trace({ points, titre, className }: { points: [number, number][]; titre: string; className?: string }) {
  const id = useId();
  if (points.length < 2) {
    return <p className="text-sm text-muted-foreground">Aucun trajet GPS enregistré.</p>;
  }
  const lats = points.map((p) => p[0]);
  const lngs = points.map((p) => p[1]);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const k = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180));
  const w = Math.max((maxLng - minLng) * k, 1e-6);
  const h = Math.max(maxLat - minLat, 1e-6);
  const s = 180 / Math.max(w, h);
  const W = w * s + 20;
  const H = h * s + 20;
  const xy = (p: [number, number]) => [10 + (p[1] - minLng) * k * s, 10 + (maxLat - p[0]) * s] as const;
  const d = points.map((p, i) => `${i ? "L" : "M"}${xy(p)[0].toFixed(1)},${xy(p)[1].toFixed(1)}`).join(" ");
  const [sx, sy] = xy(points[0]);
  const [ex, ey] = xy(points[points.length - 1]);
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t ${id}-d`} className="h-44 w-full rounded-md border bg-muted/40">
        <title id={`${id}-t`}>{titre}</title>
        <desc id={`${id}-d`}>{`Trajet de ${points.length} points GPS, du point de départ (cercle plein) au point d'arrivée (carré).`}</desc>
        <path d={d} fill="none" className="stroke-primary" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={sx} cy={sy} r="4" className="fill-emerald-700" />
        <rect x={ex - 4} y={ey - 4} width="8" height="8" className="fill-foreground" />
      </svg>
      <figcaption className="mt-1 text-xs text-muted-foreground">
        {titre} — départ ● / arrivée ■ — {points.length} points
      </figcaption>
    </figure>
  );
}

export function NoteStockage() {
  const etat = useChronos((s) => s.stockage);
  return (
    <div className="flex flex-col gap-2">
      {etat === "echec" && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-red-700 p-2 text-sm text-red-800 dark:text-red-300">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Vos derniers changements n'ont pas pu être enregistrés dans ce navigateur. Gardez cette page ouverte pour ne pas les perdre.
        </p>
      )}
      {etat === "illisible" && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-amber-700 p-2 text-sm text-amber-900 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Les données enregistrées n'ont pas pu être lues. Les changements restent en mémoire seulement.
        </p>
      )}
      {etat === "indisponible" && (
        <p role="alert" className="flex items-start gap-2 rounded-md border border-amber-700 p-2 text-sm text-amber-900 dark:text-amber-200">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          Le stockage du navigateur est indisponible : les données restent en mémoire tant que la page est ouverte.
        </p>
      )}
      <Popover>
        <PopoverTrigger className="inline-flex w-fit items-center gap-1 rounded text-xs text-muted-foreground underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          <Info className="size-3.5" aria-hidden="true" />
          Stocké dans ce navigateur
        </PopoverTrigger>
        <PopoverContent className="text-sm">
          Les données ne sont pas partagées avec d'autres personnes, ne sont pas synchronisées avec d'autres appareils ou
          navigateurs, sont visibles par toute personne utilisant ce profil de navigateur et sont supprimées si les données
          du navigateur sont effacées.
        </PopoverContent>
      </Popover>
    </div>
  );
}
