import { configuredAccess, pauseRevokedService, endpointPermissionPattern, saveAiSettings } from "./config";
import type { AiSettings } from "./types";

const lockName = "wispora.host-permissions";
export const hostPermissionPort = "host-permission-operation";
let pendingCleanup: Promise<void> | undefined;

export async function withHostPermissionUse<T>(operation: () => Promise<T>): Promise<T> {
  return await navigator.locks.request(lockName, { mode: "shared" }, operation);
}

export function releaseUnusedHostPermissions() {
  return navigator.locks.request(lockName, { ifAvailable: true }, async (lock) => {
    if (!lock) return false;
    const settings = await configuredAccess();
    const retained = settings.enabled ? settings.origin : undefined;
    const manifest = browser.runtime.getManifest();
    const required = new Set([...(manifest.host_permissions ?? []), ...(manifest.permissions ?? [])]);
    const { origins = [] } = await browser.permissions.getAll();
    const unused = origins.filter((origin) => /^https?:\/\/[^/*]+\/\*$/.test(origin)
      && origin !== retained && !required.has(origin));
    if (unused.length) await browser.permissions.remove({ origins: unused });
    return true;
  });
}

export function drainUnusedHostPermissions() {
  pendingCleanup ??= (async () => {
    while (!(await releaseUnusedHostPermissions())) {
      // Queuing an exclusive lock would block a dashboard's nested background operation.
      await new Promise<void>((resolve) => setTimeout(resolve, 500));
      // Use an extension API while we wait so MV3 does not suspend the worker mid-cleanup.
      await browser.permissions.getAll();
    }
  })().finally(() => { pendingCleanup = undefined; });
  return pendingCleanup;
}

/** Hold the permission from before the browser prompt until the operation completes. */
export async function withRequestedHostPermissions<T>(origins: string[], operation: (granted: boolean) => Promise<T>) {
  if (!origins.length) return operation(false);
  const port = browser.runtime.connect({ name: hostPermissionPort });
  try {
    return await withHostPermissionUse(async () => {
      const granted = await browser.permissions.request({ origins }).catch(() => false);
      if (!granted) return operation(false);
      return navigator.locks.request(temporaryPrefix + JSON.stringify(origins), { mode: "shared" }, () => operation(true));
    });
  } finally {
    port.disconnect();
    await releaseUnusedHostPermissions().catch(() => undefined);
  }
}

export async function saveAiSettingsWithPermission(input: AiSettings & { apiKey?: string }) {
  const origin = endpointPermissionPattern(input.endpoint);
  if (input.enabled && !(await browser.permissions.contains({ origins: [origin] }))) {
    throw new Error("需要允许访问当前 Provider 域名，才能发送 AI 请求。");
  }
  return saveAiSettings(input);
}

// These shared locks live only as long as their requesting extension contexts.
// No browsing history is persisted, even if a tab closes during an import.
const temporaryPrefix = "wispora.optional-origins:";

export async function inspectAccess() {
  const [{ origins = [] }, settings, locks] = await Promise.all([
    browser.permissions.getAll(), configuredAccess(), navigator.locks.query(),
  ]);
  const active = new Set<string>();
  for (const { name } of locks.held ?? []) {
    if (name?.startsWith(temporaryPrefix)) {
      for (const origin of JSON.parse(name.slice(temporaryPrefix.length))) active.add(origin);
    }
  }
  const aiOrigin = settings.origin;
  const manifest = browser.runtime.getManifest();
  const required = new Set([...(manifest.host_permissions ?? []), ...(manifest.permissions ?? [])]);
  const optional = origins.filter(origin => !required.has(origin));
  const temporary = optional.filter(origin => active.has(origin) && !(settings.enabled && origin === aiOrigin));
  const pending = new Set(temporary);
  return { origins: optional.filter(origin => !pending.has(origin)), temporary: temporary.length, aiOrigin };
}

export async function revokeAccess(origin: string) {
  // Never queue behind nested shared locks held by a dashboard and its worker.
  return navigator.locks.request(lockName, { ifAvailable: true }, async lock => {
    if (!lock) return "busy";
    const before = await inspectAccess();
    if (before.origins.includes(origin)) await browser.permissions.remove({ origins: [origin] });
    if (await browser.permissions.contains({ origins: [origin] })) return "failed";
    if (before.aiOrigin === origin) await pauseRevokedService(origin);
    return "removed";
  });
}

// Browser settings can remove access without going through the privacy dialog.
// Recheck after any in-flight save or explicit revocation has released the lock.
export async function reconcileRemovedAccess(origins: string[]) {
  if (!origins.length) return;
  // An exclusive waiter can deadlock nested shared operations across contexts.
  while (!await navigator.locks.request(lockName, { ifAvailable: true }, async lock => {
    if (!lock) return false;
    const { origin, enabled } = await configuredAccess();
    if (!enabled || !origin || !origins.includes(origin)) return true;
    if (!await browser.permissions.contains({ origins: [origin] })) await pauseRevokedService(origin);
    return true;
  })) {
    await new Promise<void>(resolve => setTimeout(resolve, 500));
    await browser.permissions.getAll();
  }
}

export function watchAccess(refresh: () => void) {
  const changed = () => refresh();
  browser.permissions.onAdded.addListener(changed);
  browser.permissions.onRemoved.addListener(changed);
  window.addEventListener("focus", refresh);
  return () => {
    browser.permissions.onAdded.removeListener(changed);
    browser.permissions.onRemoved.removeListener(changed);
    window.removeEventListener("focus", refresh);
  };
}

export async function openExtensionDetails() {
  const scheme = /Edg\//.test(navigator.userAgent) ? "edge" : "chrome";
  await browser.tabs.create({ url: scheme + "://extensions/?id=" + browser.runtime.id });
}
