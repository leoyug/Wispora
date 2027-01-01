import "@/src/capture/dashboardExtraction";
import { initializeButtonStyle } from "@/src/lib/buttonPreference";
import { initializeGeneral } from "@/src/lib/generalPreferences";
import React from "react";
import ReactDOM from "react-dom/client";
import "@/src/design-system/dashboard.css";
import "@/src/design-system/theme.css";
import "@/src/features/library/workbench.css";
import { ToastProvider } from "@/src/components/ui/Toast";
import { initializeTheme } from "@/src/lib/themePreferences";
import { initializeLanguage } from "@/src/i18n/language";
import { initializeSidebarPreferences } from "@/src/lib/sidebarPreferences";
import { LocaleProvider } from "@/src/components/ui/LocaleProvider";
import { App } from "./App";

await Promise.all([initializeButtonStyle(), initializeGeneral(), initializeTheme(), initializeLanguage(), initializeSidebarPreferences()]);
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LocaleProvider>
      <ToastProvider>
        <React.Suspense fallback={null}>
          <App />
        </React.Suspense>
      </ToastProvider>
    </LocaleProvider>
  </React.StrictMode>,
);
