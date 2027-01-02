import { digestScheduleKey, normalizeDigestSchedule } from "@/src/features/digest/digestPreferences";
import { authorizedDigest } from "./digestAccess";
import { mediaCatalogSchema } from "./mediaCapabilities";
import type { AiSettings, AiSettingsView, ApiKeyStorage } from "./types";
import { excludedHosts, preferenceSchema, validatePreferences } from "./preferences";
import { inferProvider, isAiProviderId } from "./presets";

const SETTINGS_KEY = "wanderland.ai.settings";
const LOCAL_KEY = "wanderland.ai.apiKey";
const SESSION_KEY = "wanderland.ai.sessionApiKey";

type ScopedKey = Pick<AiSettings, "provider" | "endpoint"> & { apiKey: string };
type StoredSettings = Partial<AiSettings> & { scopedKey?: true; sessionKeyId?: string };
let pendingSave: Promise<unknown> = Promise.resolve();

function sessionKeyName(id?: string) {
  return id ? `${SESSION_KEY}.${id}` : SESSION_KEY;
}

export const defaultAiSettings: AiSettings = {
  enabled: false,
  provider: "openai",
  endpoint: "https://api.openai.com/v1",
  model: "gpt-4.1-mini",
  apiKeyStorage: "session",
};

export function canReuseAiKey(saved: Pick<AiSettings, "provider" | "endpoint">, draft: Pick<AiSettings, "provider" | "endpoint">) {
  if (saved.provider !== draft.provider) return false;
  try {
    return assertSecureAiEndpoint(saved.endpoint).origin === assertSecureAiEndpoint(draft.endpoint).origin;
  } catch {
    return false;
  }
}

function cleanSettings(value: Partial<AiSettings> | undefined): AiSettings {
  const endpoint = value?.endpoint?.trim().replace(/\/$/, "") || defaultAiSettings.endpoint;
  const model = value?.model?.trim() || defaultAiSettings.model;
  const apiKeyStorage: ApiKeyStorage = value?.apiKeyStorage === "local" ? "local" : "session";
  const provider = isAiProviderId(value?.provider)
    ? value.provider
    : inferProvider(endpoint);
  const media = mediaCatalogSchema.safeParse(value?.media).data;
  return { ...(media?.endpoint === endpoint ? { media } : {}), ...(value?.preferences ? { preferences: preferenceSchema.parse(value.preferences) } : {}), enabled: value?.enabled === true, provider, endpoint, model, apiKeyStorage };
}

export async function getAiSettings(): Promise<AiSettingsView> {
  const { settings, apiKey } = await getStoredCredential();
  return { ...settings, hasApiKey: Boolean(apiKey) };
}

async function getStoredCredential() {
  let stored = await browser.storage.local.get([SETTINGS_KEY, LOCAL_KEY]);
  while (true) {
    const credential = await readCredential(stored);
    if (credential.apiKey || credential.settings.apiKeyStorage === "local") return credential;

    // Each save can remove the session key referenced by the previous settings.
    const current = await browser.storage.local.get([SETTINGS_KEY, LOCAL_KEY]);
    const previousSettings = stored[SETTINGS_KEY] as StoredSettings | undefined;
    const currentSettings = current[SETTINGS_KEY] as StoredSettings | undefined;
    if (previousSettings?.sessionKeyId === currentSettings?.sessionKeyId
      && previousSettings?.apiKeyStorage === currentSettings?.apiKeyStorage) return credential;
    stored = current;
  }
}

async function readCredential(stored: Record<string, unknown>) {
  const saved = stored[SETTINGS_KEY] as StoredSettings | undefined;
  const settings = cleanSettings(saved);
  if (isLocalProvider(settings.provider)) return { settings, apiKey: "" };
  const sessionKey = sessionKeyName(saved?.sessionKeyId);
  const value = settings.apiKeyStorage === "local"
    ? stored[LOCAL_KEY]
    : (await browser.storage.session.get(sessionKey))[sessionKey];
  // Legacy keys are only valid alongside legacy settings. All new writes bind the key to its endpoint.
  if (typeof value === "string" && saved && !saved.scopedKey && canReuseAiKey(settings, settings)) {
    return { settings, apiKey: value };
  }
  const credential = value as ScopedKey | undefined;
  const apiKey = typeof credential?.apiKey === "string" && canReuseAiKey(credential, settings) ? credential.apiKey : "";
  return { settings, apiKey };
}

/** For independent features. The caller must verify its own grant before sending. */
export async function getProviderCredentials() {
  const credential = await getStoredCredential();
  validateEndpoint(credential.settings);
  return credential.settings.model && (credential.apiKey || isLocalProvider(credential.settings.provider)) ? credential : null;
}

export const getDigestCredentials = getProviderCredentials;

export async function getAiCredentials(): Promise<{ settings: AiSettings; apiKey: string } | null> {
  const credential = await getStoredCredential();
  if (!credential.settings.enabled) return null;
  validateEndpoint(credential.settings);
  return credential.apiKey || isLocalProvider(credential.settings.provider) ? credential : null;
}

export async function getAiConnectionCredentials(input: AiSettings & { apiKey?: string }): Promise<{ settings: AiSettings; apiKey: string }> {
  validateEndpoint(input);
  const settings = cleanSettings(input);
  const previous = await getStoredCredential();
  const apiKey = isLocalProvider(settings.provider) ? "" : input.apiKey?.trim() || (canReuseAiKey(previous.settings, settings) ? previous.apiKey : "");
  if (!apiKey && !isLocalProvider(settings.provider)) throw new Error("请先填写 API Key。");
  return { settings, apiKey };
}

export async function getAiTestCredentials(input: AiSettings & { apiKey?: string }) {
  if (!input.model.trim()) throw new Error("请填写模型 ID。");
  return getAiConnectionCredentials(input);
}

export function saveAiSettings(input: AiSettings & { apiKey?: string }): Promise<AiSettingsView> {
  const result = pendingSave.then(() => writeAiSettings(input));
  pendingSave = result.catch(() => undefined);
  return result;
}

async function writeAiSettings(input: AiSettings & { apiKey?: string }): Promise<AiSettingsView> {
  validateEndpoint(input);
  if (!input.model.trim()) throw new Error("请填写模型 ID。");
  const previous = await getStoredCredential();
  const settings = cleanSettings(input);
  const apiKey = isLocalProvider(settings.provider) ? "" : input.apiKey?.trim() || (canReuseAiKey(previous.settings, settings) ? previous.apiKey : "");
  if (settings.preferences) {
    excludedHosts(settings.preferences.excluded);
    if (settings.enabled) validatePreferences(settings.preferences);
  }
  if (settings.enabled && !apiKey && !isLocalProvider(settings.provider)) throw new Error("请填写 API Key。");
  const sessionKeyId = settings.apiKeyStorage === "session" && apiKey ? crypto.randomUUID() : undefined;
  const saved: StoredSettings = { ...settings, scopedKey: true, ...(sessionKeyId ? { sessionKeyId } : {}) };
  const credential: ScopedKey | null = apiKey ? { provider: settings.provider, endpoint: settings.endpoint, apiKey } : null;
  const stagedKey = sessionKeyId ? sessionKeyName(sessionKeyId) : undefined;
  const oldSessionKeys = Object.keys(await browser.storage.session.get(null))
    .filter((key) => key === SESSION_KEY || key.startsWith(`${SESSION_KEY}.`));
  if (stagedKey) await browser.storage.session.set({ [stagedKey]: credential });
  try {
    await browser.storage.local.set({ [SETTINGS_KEY]: saved, [LOCAL_KEY]: settings.apiKeyStorage === "local" ? credential : null });
  } catch (error) {
    if (stagedKey) await browser.storage.session.remove(stagedKey).catch(() => undefined);
    throw error;
  }
  await browser.storage.session.remove(oldSessionKeys).catch(() => undefined);
  return { ...settings, hasApiKey: Boolean(apiKey) };
}

export async function hardenAiCredentialStorage() {
  await Promise.all([
    browser.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
    browser.storage.session.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" }),
  ]);
}

export function isLocalProvider(provider: AiSettings["provider"]) {
  return provider === "ollama";
}
export function validateEndpoint(settings: Pick<AiSettings, "provider" | "endpoint">) {
  const url = assertSecureAiEndpoint(settings.endpoint);
  if (isLocalProvider(settings.provider)) {
    if (url.protocol !== "http:" || url.port !== "11434") throw new Error("请使用本地服务的默认地址。");
  } else if (url.protocol !== "https:") throw new Error("Endpoint 必须使用 https://");
}
export function assertSecureAiEndpoint(endpoint: string) {
  const url = new URL(endpoint);
  const local = url.protocol === "http:" && ["127.0.0.1", "localhost"].includes(url.hostname)
    && url.port === "11434" && /^\/v1\/?$/.test(url.pathname) && !url.search && !url.hash;
  if (!local && url.protocol !== "https:") throw new Error("Endpoint 必须使用 https://");
  if (url.username || url.password) throw new Error("Endpoint 不能包含用户名、密码或 API Key");
  return url;
}

export function endpointPermissionPattern(endpoint: string) {
  const url = assertSecureAiEndpoint(endpoint);
  return `${url.protocol}//${url.hostname}/*`;
}

// Revoking a host must not erase or rotate credentials. A later temporary
// permission for the same site must not silently resume automatic analysis.
async function readServiceAccess() {
  const values = await browser.storage.local.get([SETTINGS_KEY, digestScheduleKey]);
  const stored = values[SETTINGS_KEY] as StoredSettings | undefined;
  const settings = cleanSettings(stored);
  const schedule = normalizeDigestSchedule(values[digestScheduleKey]);
  let origin: string | undefined;
  try { origin = endpointPermissionPattern(settings.endpoint); }
  catch { /* An invalid legacy URL cannot identify an authorized host. */ }
  return { stored, origin, schedule, digest: authorizedDigest(schedule, settings) };
}

export async function configuredAccess() {
  const { stored, origin, digest } = await readServiceAccess();
  return { enabled: stored?.enabled === true || digest, origin };
}

export async function pauseRevokedService(origin: string) {
  const access = await readServiceAccess();
  if (access.origin !== origin) return;
  const { stored, schedule, digest } = access;
  const updates: Record<string, unknown> = {};
  if (stored?.enabled) updates[SETTINGS_KEY] = { ...stored, enabled: false };
  if (digest) {
    // Keep editorial preferences and local publication, drop all AI grants together.
    updates[digestScheduleKey] = normalizeDigestSchedule({ ...schedule, authorization: undefined });
  }
  if (Object.keys(updates).length) await browser.storage.local.set(updates);
}

// Only notify other views of lost grants. Never copy service credentials into UI state.
export function watchAiRevocations(onRevoke: (feature: "organization" | "digest") => void) {
  if (typeof browser === "undefined" || !browser.storage?.onChanged) return;
  const changed: Parameters<typeof browser.storage.onChanged.addListener>[0] = (changes, area) => {
    if (area !== "local") return;
    const service = changes[SETTINGS_KEY];
    if ((service?.oldValue as StoredSettings | undefined)?.enabled &&
        !(service?.newValue as StoredSettings | undefined)?.enabled) onRevoke("organization");
    const digest = changes[digestScheduleKey];
    if (digest && normalizeDigestSchedule(digest.oldValue).authorization &&
        !normalizeDigestSchedule(digest.newValue).authorization) onRevoke("digest");
  };
  browser.storage.onChanged.addListener(changed);
  return () => browser.storage.onChanged.removeListener(changed);
}
