import { useCallback, useEffect, useRef, useState } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";

export function useBatchSelection(items: LibraryItem[], scope: string) {
  const [ids, setIds] = useState<Set<string> | null>(null);
  const anchor = useRef<string | null>(null);
  const active = ids !== null;
  const selected = items.filter((row) => ids?.has(row.id));
  const [busy, setBusy] = useState(false);
  const exit = useCallback(() => {
    anchor.current = null;
    setIds(null);
  }, []);
  useEffect(exit, [scope, exit]);
  useEffect(() => {
    const available = new Set(items.map((item) => item.id));
    setIds((old) => (old && [...old].some((id) => !available.has(id)) ? new Set([...old].filter((id) => available.has(id))) : old));
  }, [items]);
  const all = useCallback(
    (value: boolean) => {
      anchor.current = null;
      setIds(new Set(value ? items.map((row) => row.id) : []));
    },
    [items],
  );
  useEffect(() => {
    if (!active) return;
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]'))
        return;
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        exit();
        requestAnimationFrame(() => document.querySelector<HTMLElement>(".batch-start")?.focus({ preventScroll: true }));
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a") {
        event.preventDefault();
        if (!busy) all(true);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [active, busy, exit, all]);
  const toggle = useCallback(
    (id: string, shift: boolean) => {
      if (busy) return;
      const start = shift ? items.findIndex((row) => row.id === anchor.current) : -1;
      const end = items.findIndex((row) => row.id === id);
      if (start < 0) anchor.current = id;
      setIds((old) => {
        if (!old) return old;
        const next = new Set(old);
        if (start >= 0) for (const row of items.slice(Math.min(start, end), Math.max(start, end) + 1)) next.add(row.id);
        else if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [busy, items],
  );
  return {
    ids,
    active,
    selected,
    toggle,
    all,
    busy,
    setBusy,
    exit,
    enter: () => {
      all(false);
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".batch-all")?.focus({ preventScroll: true }));
    },
  };
}
