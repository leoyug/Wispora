import type { AiSettings } from "./types";
import type { DigestSchedule } from "@/src/features/digest/digestPreferences";

export function digestTarget(service: AiSettings) {
  return JSON.stringify([service.provider, service.endpoint, service.model]);
}

export function digestConfirmation(schedule: DigestSchedule) {
  const o = schedule.options;
  return JSON.stringify([
    schedule.authorization,
    schedule.frequency,
    o?.kinds,
    o?.wholeIssue,
    o?.includePast,
    o?.focus,
    o?.headlinePrompt,
    o?.leadPrompt,
    o?.itemPrompt,
    o?.language,
    o?.length,
    o?.voice,
    o?.vision,
    o?.generation,
    o?.imageModel,
    o?.style,
  ]);
}

export function authorizedDigest(schedule: DigestSchedule, service: AiSettings) {
  return schedule.options?.ai === true && schedule.authorization === digestTarget(service);
}
