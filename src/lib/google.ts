/* Google Maps JavaScript API (clé : VITE_GOOGLE_MAPS_API_KEY). */
/* eslint-disable @typescript-eslint/no-explicit-any */
const CLE = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;
export const googleActif = Boolean(CLE);

let chargement: Promise<any> | null = null;

export function chargerGoogle(): Promise<any> {
  if (!CLE) return Promise.reject(new Error("Clé Google Maps absente"));
  const w = window as any;
  if (w.google?.maps?.importLibrary) return Promise.resolve(w.google);
  if (!chargement) {
    chargement = new Promise((resolve, reject) => {
      w.__chronosGoogleOk = () => resolve(w.google);
      const s = document.createElement("script");
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(CLE)}&v=weekly&language=fr&region=CA&loading=async&callback=__chronosGoogleOk`;
      s.async = true;
      s.onerror = () => reject(new Error("Chargement Google Maps impossible"));
      document.head.appendChild(s);
    });
  }
  return chargement;
}

/** Distance routière (km, 2 décimales) entre deux intersections, en voiture. */
export async function distanceGoogle(origine: string, destination: string): Promise<number> {
  const google = await chargerGoogle();
  const { DirectionsService } = await google.maps.importLibrary("routes");
  const svc = new DirectionsService();
  const res = await svc.route({
    origin: origine,
    destination,
    travelMode: "DRIVING",
    provideRouteAlternatives: false,
    region: "CA",
  });
  const m = res.routes?.[0]?.legs?.[0]?.distance?.value;
  if (typeof m !== "number") throw new Error("Aucun trajet trouvé");
  return Math.round((m / 1000) * 100) / 100;
}

export function adresseIntersection(rue: string, inter: string, ville: string) {
  return `${rue} & ${inter}${ville.trim() ? `, ${ville.trim()}` : ""}, QC, Canada`;
}

/** Lien Google Maps du trajet (20 points max). */
export function lienTrajet(trace: [number, number][]) {
  if (trace.length < 2) return "";
  const n = Math.min(20, trace.length);
  const pts = Array.from({ length: n }, (_, i) => trace[Math.round((i * (trace.length - 1)) / (n - 1))]);
  return `https://www.google.com/maps/dir/${pts.map(([a, b]) => `${a},${b}`).join("/")}`;
}
