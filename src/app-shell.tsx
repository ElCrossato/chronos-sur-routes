import type { ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { useChronos } from "@/lib/chronos";

export function AppShell({ children }: { children: ReactNode }) {
  const bureau = useChronos((s) => s.parametres.bureau);
  const depot = useChronos((s) => s.parametres.depot);
  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#contenu"
        className="sr-only z-50 rounded bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:outline-2 focus:outline-ring"
      >
        Aller au contenu
      </a>
      <header className="sticky top-0 z-30 bg-red-800 text-white print:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-2.5">
          <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden="true">
            <circle cx="16" cy="17" r="12" fill="none" stroke="currentColor" strokeWidth="2.5" />
            <rect x="13" y="2" width="6" height="3" rx="1" fill="currentColor" />
            <path d="M16 17 L16 9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M16 17 L21 20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <div className="min-w-0 flex-1">
            <p className="text-base leading-tight font-semibold">Chronos sur Routes</p>
            <p className="truncate text-xs text-red-50">
              {bureau || "Bureau ?"} · {depot || "Dépôt ?"}
            </p>
          </div>
        </div>
      </header>
      <main className="flex flex-1 flex-col">
        {children}
      </main>
      <Toaster />
    </div>
  );
}

export default AppShell;
