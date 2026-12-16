import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { readLibrary } from "@/src/db/backup";
import { librarySignature } from "@/src/db/libraryUsage";
import { backupState, reminderDue, subscribeBackup, updateBackupStatus } from "@/src/lib/backupPreferences";

export function useBackupReminder(viewing = false) {
  const [state, setState] = useState<Awaited<ReturnType<typeof backupState>>>();
  const [now, setNow] = useState(Date.now);
  const [seenHere, setSeenHere] = useState(false);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      void backupState()
        .then((value) => {
          if (active) setState(value);
        })
        .catch(() => undefined);
    refresh();
    const unsubscribe = subscribeBackup(refresh);
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      active = false;
      unsubscribe();
      clearInterval(timer);
    };
  }, []);
  const due = !!state && reminderDue(state.interval, state.status, now);
  const signature = state?.status.signature ?? "empty";
  const changed = useLiveQuery(
    async () => due && (await librarySignature(await readLibrary())) !== signature,
    [due, signature],
  );
  useEffect(() => {
    if (viewing && due && changed) {
      setSeenHere(true);
      void updateBackupStatus({ seen: Date.now() }).catch(() => undefined);
    }
  }, [viewing, due, changed]);
  return { state, remind: !!(due && changed) || seenHere, dismiss: () => setSeenHere(false) };
}
