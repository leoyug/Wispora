import { localOnlyDigest } from "@/src/domain/digestEdition";
import { supportsVision, compressImage, describeScreenshot, generateCover } from "./digestMedia";
import { assembleDigest, digestEvidence, digestInstruction, digestResponseFormat } from "./digestEngine";
import { buildDigest, rankDigestEntries, type ContentDigest } from "@/src/domain/digest";
import type { LibraryItem } from "@/src/domain/inspiration";
import {
  digestScheduleKey,
  normalizeDigestSchedule,
  readDigestPreference,
} from "@/src/features/digest/digestPreferences";
import { endpointPermissionPattern, getDigestCredentials } from "./config";
import { authorizedDigest, digestConfirmation } from "./digestAccess";
import { permitsWebsite } from "./preferences";
import { aiRequestOptions } from "./presets";
import { completionUrl } from "./openAiCompatibleProvider";
import { getAppLanguage } from "@/src/i18n/language";
import type { DigestOptions } from "@/src/domain/digestOptions";

// Construct a new allowlist for every request. Never serialize a library record or a snapshot.
export function digestSources(items: LibraryItem[], options: DigestOptions, excluded: string) {
  return items.filter((item) => {
    if (item.archivedAt || !options.kinds.includes(item.kind)) return false;
    if (![item.originalUrl, item.canonicalUrl].every((url) => /^https?:\/\//i.test(url))) return false;
    if (!permitsWebsite(excluded, { url: item.canonicalUrl, originalUrl: item.originalUrl })) return false;
    return true;
  });
}

type Scheduled = { edition: ContentDigest; grant: number; beforeSend?: () => Promise<boolean> };
async function prepareDigest(confirmation: string, load: () => Promise<LibraryItem[]>, scheduled?: Scheduled) {
  const [items, language] = await Promise.all([load(), getAppLanguage()]);
  const credential = await getDigestCredentials();
  if (!credential) return null;
  const { settings, apiKey } = credential;
  const origin = endpointPermissionPattern(settings.endpoint);
  if (!(await browser.permissions.contains({ origins: [origin] }))) return null;
  const schedule = normalizeDigestSchedule(await readDigestPreference(digestScheduleKey));
  const o = schedule.options;
  if (!o || !authorizedDigest(schedule, settings) || confirmation !== digestConfirmation(schedule)) return null;
  // Anchor before site filtering. An excluded period must not silently shift the preview into an older one.
  const recent = items.reduce(
    (latest, item) => (!item.archivedAt && o.kinds.includes(item.kind) ? Math.max(latest, item.createdAt) : latest),
    -Infinity,
  );
  if (!scheduled && !Number.isFinite(recent)) return null;
  const allowed = digestSources(items, o, settings.preferences?.excluded ?? "");
  const edition = scheduled?.edition;
  if (
    scheduled &&
    (!o.automatic ||
      schedule.automaticSince !== scheduled.grant ||
      scheduled.edition.kind !== schedule.frequency ||
      scheduled.edition.periodEnd <= scheduled.grant ||
      scheduled.edition.periodEnd > Date.now())
  )
    return null;
  const live = new Map(allowed.map((item) => [item.id, item]));
  const eligible = (entry: ContentDigest["entries"][number]) => {
    const item = live.get(entry.id);
    return (
      item &&
      item.url === entry.url &&
      item.kind === entry.kind &&
      item.title === entry.title &&
      JSON.stringify(item.tags) === JSON.stringify(entry.tags)
    );
  };
  const entries = edition ? rankDigestEntries(edition.entries.filter(eligible), o.focus).slice(0, 20) : [];
  const issue = edition
    ? {
        ...edition,
        entries,
        retrospective: o.includePast
          ? edition.retrospective
              .filter((e) => eligible(e) && entries.some((item) => item.id === e.connection?.currentId))
              .slice(0, 3)
          : [],
      }
    : buildDigest(schedule.frequency === "daily" ? "daily" : "weekly", recent, allowed, Date.now(), o.includePast, {
        focus: o.focus,
        previewLimit: 20,
      });
  if (!issue.entries.length) return scheduled ? localOnlyDigest : null;
  const outputLanguage = o.language === "auto" ? (language === "en-US" ? "en" : "zh") : o.language;
  const data = {
    current: digestEvidence(issue.entries, "C"),
    past: digestEvidence(issue.retrospective, "P").map((entry, i) => ({
      ...entry,
      forSource: "C" + (1 + issue.entries.findIndex((e) => e.id === issue.retrospective[i]?.connection?.currentId)),
    })),
    focus: o.focus,
    language: outputLanguage,
  };
  const identity = JSON.stringify([
    data,
    issue.id,
    ...[...issue.entries, ...issue.retrospective].map((e) => [e.id, e.url]),
  ]);
  return { settings, apiKey, issue, options: o, outputLanguage, data, identity, live };
}

export async function generateDigest(confirmation: string, load: () => Promise<LibraryItem[]>, scheduled?: Scheduled) {
  // Finish the durable write before the final permission and source checks.
  if (scheduled?.beforeSend && !(await scheduled.beforeSend())) return null;
  const prepared = await prepareDigest(confirmation, load, scheduled);
  if (prepared === localOnlyDigest) return localOnlyDigest;
  if (!prepared) return null;
  const { settings, apiKey, issue, options, outputLanguage, data } = prepared;
  const config = aiRequestOptions(settings);
  const response = await fetch(completionUrl(settings.endpoint), {
    method: "POST",
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(scheduled ? Math.min(27000, config.timeoutMs ?? 30000) : (config.timeoutMs ?? 30000)),
    headers: { "Content-Type": "application/json", ...(apiKey ? { Authorization: "Bearer " + apiKey } : {}) },
    body: JSON.stringify({
      model: settings.model,
      ...config.extraBody,
      [config.tokenParameter ?? "max_tokens"]: config.maxTokens ?? 4096,
      response_format: digestResponseFormat(config.format),
      messages: [
        {
          role: "system",
          content: digestInstruction(options, outputLanguage, issue.kind),
        },
        { role: "user", content: JSON.stringify(data) },
      ],
    }),
  });
  if (!response.ok) return null;
  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason && choice.finish_reason !== "stop") return null;
  const text = choice?.message?.content;
  if (typeof text !== "string" || !text.trim() || (apiKey && text.includes(apiKey))) return null;
  // Drop stale results after revocation, exclusion, deletion or changes to the evidence.
  const latest = await prepareDigest(confirmation, load, scheduled);
  if (!latest || latest === localOnlyDigest || latest.identity !== prepared.identity) return null;
  const result = assembleDigest(text, latest.issue, options, outputLanguage);
  if (!result) return null;
  const refresh = async () => {
    const next = await prepareDigest(confirmation, load, scheduled);
    return next !== localOnlyDigest && next?.identity === prepared.identity ? next : null;
  };
  // One current feature at most. A website cover must be a local user-selected screenshot.
  const feature = result.editorial?.groups
    .flatMap((group) => group.items)
    .find((item) => {
      const entry = latest.issue.entries.find((e) => e.id === item.entryId);
      return item.level === "feature" && entry?.kind === "website" && entry.cover.isUserSelected && entry.cover.blob;
    });
  const screenshot = async (state: typeof prepared) => {
    if (!feature || !state || !state.options.vision || !supportsVision(state.settings)) return;
    const cover = state.live.get(feature.entryId)?.cover;
    if (!cover?.isUserSelected || !cover.blob) return;
    return compressImage(cover.blob, 768, 180000).catch(() => undefined);
  };
  const image = await screenshot(latest);
  let observation: string | undefined;
  if (image && feature) {
    const original = latest.issue.entries.find((e) => e.id === feature.entryId)!.cover.blob!;
    const matches = !scheduled || image === (await compressImage(original, 768, 180000).catch(() => undefined));
    if (matches) {
      const current = await refresh();
      if (!current) return null;
      if (image === (await screenshot(current))) {
        const checked = await refresh();
        if (!checked) return null;
        // The cover can change independently of the title and tags in identity.
        if (image === (await screenshot(checked)))
          observation = await describeScreenshot(checked, image, outputLanguage).catch(() => undefined);
      }
    }
  }
  let generatedCover: string | undefined;
  if (options.generation === "ai") {
    const current = await refresh();
    if (!current) return null;
    generatedCover = await generateCover(current, options, result.title).catch(() => undefined);
  }
  if (image || options.generation === "ai") {
    const final = await refresh();
    if (!final) return null;
    if (feature && observation && image === (await screenshot(final)))
      feature.comment = [feature.comment, observation].join(" ");
  }
  if (scheduled && result.editorial) {
    const remaining = scheduled.edition.entries.filter((e) => !issue.entries.some((item) => item.id === e.id));
    if (remaining.length)
      result.editorial.groups.push({
        title: outputLanguage === "en" ? "Other saves" : "其他收藏",
        items: remaining.map((e) => ({ entryId: e.id, level: "title" })),
      });
  }
  // Extension messages use JSON. Keep blobs and source metadata in the dashboard.
  return {
    ...(generatedCover ? { generatedCover } : {}),
    title: result.title,
    introduction: result.introduction,
    editorial: result.editorial!,
    periodStart: result.periodStart,
    entries: result.entries.map((e) => e.id),
    retrospective: result.retrospective.map((e) => e.id),
  };
}

export async function previewDigest(confirmation: string, load: () => Promise<LibraryItem[]>) {
  const result = await generateDigest(confirmation, load);
  return result === localOnlyDigest ? null : result;
}
