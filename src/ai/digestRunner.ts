import { digestRepository as repository } from "@/src/db/digestRepository";
import { inspirationRepository } from "@/src/db/repository";
import { digestPeriod } from "@/src/domain/digest";
import { defaultDigestOptions } from "@/src/domain/digestOptions";
import { getAppLanguage } from "@/src/i18n/language";
import {
  digestScheduleKey,
  normalizeDigestSchedule,
  readDigestPreference,
} from "@/src/features/digest/digestPreferences";
import { digestConfirmation } from "./digestAccess";
import { generateDigest } from "./digestService";

export const digestAlarm = "wispora.digest.publish";
const wake = (when: number) => browser.alarms.create(digestAlarm, { when });

export async function runDigestCycle(retryId?: string) {
  const schedule = normalizeDigestSchedule(await readDigestPreference(digestScheduleKey));
  const { frequency, automaticSince: grant, since, options = defaultDigestOptions } = schedule;
  if (frequency === "off") {
    await repository.discardObsoleteJobs();
    await browser.alarms.clear(digestAlarm);
    return;
  }
  const now = Date.now();
  const boundary = digestPeriod(frequency, now).end + 1000;
  // Arm recovery before the first write, including a partial catch-up after browser shutdown.
  await wake(Math.min(boundary, now + 330000));
  await repository.discardObsoleteJobs(grant);
  if (retryId && grant) await repository.retry(retryId);
  await repository.ensureScheduledDigests(frequency, now, since, options, grant, (await getAppLanguage()) === "en-US");
  let next = boundary;
  if (grant)
    for (const job of await repository.jobs()) {
      if (job.grant !== grant || job.status === "failed") continue;
      if (job.status === "running" && job.expiresAt > Date.now()) {
        next = Math.min(next, job.expiresAt + 1000);
        continue;
      }
      await wake(Math.min(next, Date.now() + 330000));
      const token = await repository.claim(job.id, grant);
      if (!token) continue;
      const edition = await repository.get(job.id);
      const result =
        edition && !edition.editorial
          ? await generateDigest(digestConfirmation(schedule), () => inspirationRepository.listLibraryItems(), {
              edition,
              beforeSend: () => repository.markDispatched(job.id, token),
              grant,
            }).catch(() => null)
          : null;
      await repository.finish(job.id, token, result);
    }
  await wake(next);
}
