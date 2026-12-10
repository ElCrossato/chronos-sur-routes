import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import { AppShell } from "./app-shell";
import { HomePage } from "./home";
import { ConfirmDialogProvider } from "@/components/confirm-dialog";
import { demarrerSync } from "@/lib/sync";

demarrerSync().catch(() => undefined);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => undefined));
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConfirmDialogProvider>
      <AppShell>
        <HomePage />
      </AppShell>
    </ConfirmDialogProvider>
  </StrictMode>,
);
