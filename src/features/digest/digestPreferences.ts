import type { DigestKind } from "@/src/domain/digest";

export type DigestFrequency = "off" | DigestKind;
export type DigestSchedule = { frequency: DigestFrequency; since?: number };

export const digestScheduleKey = "wispora.digest.schedule";
export const digestSeenKey = "wispora.digest.seenThrough";

function extensionStorage() {
  return typeof browser !== "undefined" && browser.runtime?.id ? browser.storage : undefined;
}

export async function readDigestPreference(key: string): Promise<unknown> {
  const storage = extensionStorage();
  if (storage) return (await storage.local.get(key))[key];
  const stored = localStorage.getItem(key);
  return stored === null ? undefined : JSON.parse(stored);
}

export async function writeDigestPreference(key: string, value: DigestSchedule | number) {
  const storage = extensionStorage();
  if (storage) await storage.local.set({ [key]: value });
  else localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event("digest-preferences-changed"));
}

export function subscribeDigestPreferences(refresh: () => void) {
  const storage = extensionStorage();
  const onExtensionChange: Parameters<NonNullable<typeof storage>["onChanged"]["addListener"]>[0] = (changes, area) => {
    if (area === "local" && (digestScheduleKey in changes || digestSeenKey in changes)) refresh();
  };
  const onStorageChange = (event: StorageEvent) => {
    if (event.key === digestScheduleKey || event.key === digestSeenKey || event.key === null) refresh();
  };
  storage?.onChanged.addListener(onExtensionChange);
  window.addEventListener("storage", onStorageChange);
  window.addEventListener("digest-preferences-changed", refresh);
  return () => {
    storage?.onChanged.removeListener(onExtensionChange);
    window.removeEventListener("storage", onStorageChange);
    window.removeEventListener("digest-preferences-changed", refresh);
  };
}

export function normalizeDigestSchedule(value: unknown): DigestSchedule {
  const schedule = value as Partial<DigestSchedule> | null | undefined;
  const frequency = schedule?.frequency;
  if (frequency !== "off" && frequency !== "daily" && frequency !== "weekly") return { frequency: "weekly" };
  const since = schedule?.since;
  return { frequency, since: typeof since === "number" && Number.isFinite(since) ? since : undefined };
}
