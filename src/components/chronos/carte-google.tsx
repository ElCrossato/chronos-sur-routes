/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { chargerGoogle, googleActif } from "@/lib/google";
import { Trace } from "./visuels";

/** Trajet sur une carte Google Maps (repli : tracé SVG si la clé est absente ou en erreur). */
export function TraceAuto({ points, titre, className }: { points: [number, number][]; titre: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [erreur, setErreur] = useState(false);
  useEffect(() => {
    if (!googleActif || points.length < 2 || !ref.current) return;
    let annule = false;
    chargerGoogle()
      .then(async (google) => {
        const { Map, Polyline } = await google.maps.importLibrary("maps");
        const { Marker } = await google.maps.importLibrary("marker");
        if (annule || !ref.current) return;
        const path = points.map(([lat, lng]) => ({ lat, lng }));
        const map = new Map(ref.current, { disableDefaultUI: true, zoomControl: true, gestureHandling: "cooperative" });
        new Polyline({ path, map, strokeColor: "#b91c1c", strokeWeight: 4 });
        new Marker({ position: path[0], map, label: "D" });
        new Marker({ position: path[path.length - 1], map, label: "A" });
        const b = new google.maps.LatLngBounds();
        path.forEach((p: any) => b.extend(p));
        map.fitBounds(b, 24);
      })
      .catch(() => setErreur(true));
    return () => {
      annule = true;
    };
  }, [points]);
  if (!googleActif || erreur || points.length < 2) return <Trace points={points} titre={titre} className={className} />;
  return (
    <figure className={className}>
      <div ref={ref} role="img" aria-label={`${titre} — carte du trajet`} className="h-56 w-full rounded-md border" />
      <figcaption className="mt-1 text-xs text-muted-foreground">{titre} — départ D / arrivée A — {points.length} points</figcaption>
    </figure>
  );
}
