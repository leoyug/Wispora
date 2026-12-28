import { digestOptions, type DigestOptions } from "@/src/domain/digestOptions";
import type { DigestKind } from "@/src/domain/digest";

export type DigestFrequency = "off" | DigestKind;
export type DigestSchedule = {
  frequency: DigestFrequency;
  since?: number;
  options?: DigestOptions;
  authorization?: string;
  wholeIssueGrant?: string;
  visionGrant?: string;
  imageGrant?: string;
  automaticSince?: number;
};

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
  const raw = schedule?.options;
  const parsed = digestOptions.safeParse(raw);
  const options = parsed.success ? parsed.data : undefined;
  // Legacy preview flags and invalid scope defaults never grant permission.
  const authorization =
    typeof schedule?.authorization === "string" &&
    raw?.ai === true &&
    typeof raw.includePast === "boolean" &&
    Array.isArray(raw.kinds) &&
    raw.kinds.length &&
    raw.kinds.every((kind) => ["website", "article", "follow"].includes(kind))
      ? schedule.authorization
      : undefined;
  if (options && !authorization) Object.assign(options, { ai: false, vision: false, generation: "local" });
  // Previous versions saved display preferences without consent to send images.
  const wholeIssueGrant = authorization && options?.wholeIssue && schedule?.wholeIssueGrant === authorization
    ? authorization : undefined;
  if (options && !wholeIssueGrant) options.wholeIssue = false;
  const visionGrant =
    authorization && options?.vision && schedule?.visionGrant === authorization ? authorization : undefined;
  const imageGrant =
    authorization &&
    options?.generation === "ai" &&
    raw?.imageModel === options.imageModel &&
    schedule?.imageGrant === JSON.stringify([authorization, options.imageModel])
      ? schedule.imageGrant
      : undefined;
  if (options && !visionGrant) options.vision = false;
  if (options && !imageGrant) options.generation = "local";
  const start = schedule?.automaticSince;
  const automaticSince =
    authorization &&
    options?.automatic &&
    frequency !== "off" &&
    typeof start === "number" &&
    Number.isFinite(start) &&
    start > 0
      ? start
      : undefined;
  if (options && !automaticSince) options.automatic = false;
  return {
    frequency,
    ...(wholeIssueGrant ? { wholeIssueGrant } : {}),
    ...(visionGrant ? { visionGrant } : {}),
    ...(imageGrant ? { imageGrant } : {}),
    ...(automaticSince ? { automaticSince } : {}),
    ...(options ? { options } : {}),
    ...(authorization ? { authorization } : {}),
    since: typeof since === "number" && Number.isFinite(since) ? since : undefined,
  };
}
