export type ButtonStyle = "flat" | "raised";
export const BUTTON_STYLE_KEY = "wispora.appearance.buttonStyle";

// Missing values belong to users upgrading from the original flat UI.
export function normalizeButtonStyle(value: unknown): ButtonStyle {
  return value === "raised" ? "raised" : "flat";
}

export async function initializeInstalledButtonStyle(reason: string) {
  if (reason !== "install") return;
  const stored = await browser.storage.local.get(BUTTON_STYLE_KEY);
  if (stored[BUTTON_STYLE_KEY] === undefined) {
    await browser.storage.local.set({ [BUTTON_STYLE_KEY]: "raised" });
  }
}

let current: ButtonStyle = "flat";
const listeners = new Set<() => void>();
export const getButtonStyle = () => current;
export function subscribeButtonStyle(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function applyButtonStyle(value: unknown) {
  const next = normalizeButtonStyle(value);
  if (current === next) return;
  current = next;
  listeners.forEach(listener => listener());
}

function hasStorage() {
  return typeof browser !== "undefined" && !!browser.runtime?.id && !!browser.storage?.local;
}

export async function initializeButtonStyle() {
  if (hasStorage()) {
    browser.storage.onChanged.addListener((changes, area) => {
      if (area === "local" && changes[BUTTON_STYLE_KEY]) applyButtonStyle(changes[BUTTON_STYLE_KEY].newValue);
    });
    const stored: Record<string, unknown> = await browser.storage.local.get(BUTTON_STYLE_KEY).catch(() => ({}));
    applyButtonStyle(stored[BUTTON_STYLE_KEY]);
  } else {
    try { applyButtonStyle(localStorage.getItem(BUTTON_STYLE_KEY)); } catch { /* Preview only. */ }
  }
}

export async function setButtonStyle(value: ButtonStyle) {
  if (hasStorage()) await browser.storage.local.set({ [BUTTON_STYLE_KEY]: value });
  else localStorage.setItem(BUTTON_STYLE_KEY, value);
  applyButtonStyle(value);
}
