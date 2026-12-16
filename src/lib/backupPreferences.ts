import { z } from "zod";
import { APP_LANGUAGE_KEY } from "@/src/i18n/language";
import { THEME_PREFERENCE_KEY } from "./themePreferences";
import { normalizeGeneral } from "./generalPreferences";

export const intervals = ["off", "weekly", "fortnightly", "monthly"] as const;
export type Interval = (typeof intervals)[number];
const general = "wispora.general";
const digest = "wispora.digest.schedule";
const intervalKey = "wispora.backup.interval";
const statusKey = "wispora.backup.status";
const keys = [APP_LANGUAGE_KEY, THEME_PREFERENCE_KEY, general, digest, intervalKey];

// Never enumerate extension storage. Reconstruct nested objects from known fields only.
export const portablePreferences = z.object({
  [APP_LANGUAGE_KEY]: z.enum(["system", "zh-CN", "en-US"]).optional(),
  [THEME_PREFERENCE_KEY]: z.enum(["system", "light", "dark"]).optional(),
  [general]: z.object({}).passthrough().transform(normalizeGeneral).optional(),
  [digest]: z.object({ frequency: z.enum(["off", "daily", "weekly"]) }).optional(),
  [intervalKey]: z.enum(intervals).optional(),
});
export type PortablePreferences = z.infer<typeof portablePreferences>;
export type BackupStatus = { started: number; seen?: number; last?: number; captured?: number; signature?: string };

function extension() {
  return typeof browser !== "undefined" && browser.runtime?.id;
}
async function read(names: string[]) {
  if (extension()) return browser.storage.local.get(names);
  const values: Record<string, unknown> = {};
  for (const name of names) {
    const value = localStorage.getItem(name);
    if (value !== null) values[name] = value.startsWith("{") ? JSON.parse(value) : value;
  }
  return values;
}
async function write(values: Record<string, unknown>) {
  if (extension()) return browser.storage.local.set(values);
  for (const [key, value] of Object.entries(values))
    localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
  window.dispatchEvent(new Event("backup-change"));
}
export async function readPreferences() {
  return portablePreferences.parse(await read(keys));
}
export async function canRestorePreferences(prefs?: PortablePreferences) {
  return !!prefs && Object.keys(prefs).length > 0 && !Object.keys(await read(keys)).length;
}
export async function applyPreferences(prefs: PortablePreferences) {
  const values = portablePreferences.parse(prefs);
  if (values[digest]) Object.assign(values[digest], { since: Date.now() });
  await write(values);
}
export async function backupState() {
  const data = await read([intervalKey, statusKey]);
  const status = data[statusKey] as BackupStatus | undefined;
  const interval = z.enum(intervals).catch("monthly").parse(data[intervalKey]);
  if (status) return { interval, status };
  const initial = { started: Date.now() };
  await write({ [statusKey]: initial });
  return { interval, status: initial as BackupStatus };
}
export async function updateBackupStatus(patch: Partial<BackupStatus>, interval?: Interval) {
  const { status } = await backupState();
  await write({ [statusKey]: { ...status, ...patch }, ...(interval ? { [intervalKey]: interval } : {}) });
}
export function subscribeBackup(refresh: () => void) {
  if (extension()) {
    const listener = (changes: Record<string, unknown>) => {
      if (statusKey in changes || intervalKey in changes) refresh();
    };
    browser.storage.onChanged.addListener(listener);
    return () => browser.storage.onChanged.removeListener(listener);
  }
  window.addEventListener("backup-change", refresh);
  window.addEventListener("storage", refresh);
  return () => {
    window.removeEventListener("backup-change", refresh);
    window.removeEventListener("storage", refresh);
  };
}

export function reminderDue(interval: Interval, status: BackupStatus, now: number) {
  if (interval === "off") return false;
  const date = new Date(Math.max(status.started, status.last ?? 0, status.seen ?? 0));
  if (interval === "monthly") {
    const day = date.getDate();
    date.setMonth(date.getMonth() + 1, 1);
    const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
    date.setDate(Math.min(day, last));
  } else date.setDate(date.getDate() + (interval === "weekly" ? 7 : 14));
  return now >= date.getTime();
}
