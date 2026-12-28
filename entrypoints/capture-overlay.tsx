import { applyButtonStyle } from "@/src/lib/buttonPreference";
import React from "react";
import ReactDOM from "react-dom/client";
import captureCss from "@/src/design-system/capture.css?inline";
import type { CaptureContext, ExtensionRequest } from "@/src/capture/types";
import { CapturePanel } from "@/src/features/capture/CapturePanel";
import { LocaleProvider } from "@/src/components/ui/LocaleProvider";
import panelCss from "@/src/features/capture/capture-panel.css?inline";
import { applyLanguagePreference, getAppLanguageSnapshot, normalizeLanguagePreference, subscribeLanguage } from "@/src/i18n/language";

const HOST_NAME = "wispora-capture-overlay";
const CLOSE_EVENT = "wispora:capture-overlay-close";

export default defineUnlistedScript({
  globalName: true,
  main() {
    const existing = document.querySelector(HOST_NAME);
    if (existing) {
      existing.dispatchEvent(new CustomEvent(CLOSE_EVENT));
      return;
    }

    const host = document.createElement(HOST_NAME);
    host.style.cssText = "all:initial!important;color-scheme:light!important;position:fixed!important;top:0!important;right:0!important;width:0!important;height:0!important;overflow:visible!important;z-index:2147483647!important;display:block!important;";
    host.dataset.theme = "light";
    const shadow = host.attachShadow({ mode: "closed" });
    // Let React and native editing handle the event before it reaches page shortcuts.
    // Shadow DOM isolates styles, but composed keyboard events still escape it.
    const containKeyboardEvent = (event: Event) => event.stopPropagation();
    for (const type of ["keydown", "keypress", "keyup"]) {
      shadow.addEventListener(type, containKeyboardEvent);
    }
    const style = document.createElement("style");
    style.textContent = `${captureCss.replaceAll(":root", ":host")}\n${panelCss}`;
    const container = document.createElement("div");
    container.className = "capture-overlay-root";
    shadow.append(style, container);
    (document.body ?? document.documentElement).append(host);

    const root = ReactDOM.createRoot(container);
    const unsubscribeLanguage = subscribeLanguage(() => { host.lang = getAppLanguageSnapshot(); });
    let resolveInitialLanguage: () => void = () => {};
    const initialLanguage = new Promise<void>((resolve) => { resolveInitialLanguage = resolve; });
    const languagePort = browser.runtime.connect({ name: "capture-language" });
    languagePort.onMessage.addListener((value: { language: unknown; buttonStyle: unknown }) => {
      applyButtonStyle(value.buttonStyle);
      applyLanguagePreference(normalizeLanguagePreference(value.language));
      resolveInitialLanguage();
    });
    languagePort.onDisconnect.addListener(resolveInitialLanguage);
    const close = () => {
      unsubscribeLanguage();
      languagePort.disconnect();
      root.unmount();
      host.remove();
    };
    host.addEventListener(CLOSE_EVENT, close, { once: true });
    const page = { title: document.title, url: location.href };
    const context = browser.runtime.sendMessage({ type: "capture:context" } satisfies ExtensionRequest)
      .catch(() => undefined) as Promise<CaptureContext | undefined>;
    void Promise.all([initialLanguage, context]).then(([, initial]) => {
      if (host.isConnected) {
        host.lang = getAppLanguageSnapshot();
        root.render(<React.StrictMode><LocaleProvider><CapturePanel page={page} initial={initial} onClose={close} /></LocaleProvider></React.StrictMode>);
      }
    });
  },
});
