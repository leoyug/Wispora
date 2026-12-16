import { useEffect, useState } from "react";
import { digestScheduleKey, digestSeenKey, normalizeDigestSchedule, readDigestPreference, subscribeDigestPreferences, type DigestSchedule } from "./digestPreferences";

export function useDigestPreferences() {
  const [preferences, setPreferences] = useState<{ schedule: DigestSchedule; seenThrough: number }>();
  useEffect(() => {
    let revision = 0;
    const refresh = () => {
      const request = ++revision;
      void Promise.all([readDigestPreference(digestScheduleKey), readDigestPreference(digestSeenKey)])
        .then(([schedule, seenThrough]) => {
          if (request !== revision) return;
          setPreferences({ schedule: normalizeDigestSchedule(schedule), seenThrough: typeof seenThrough === "number" ? seenThrough : 0 });
        })
        .catch(() => undefined);
    };
    const unsubscribe = subscribeDigestPreferences(refresh);
    refresh();
    return () => { revision++; unsubscribe(); };
  }, []);
  return preferences;
}
