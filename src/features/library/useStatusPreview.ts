import { useCallback, useEffect, useState } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";

type Field = "isRead" | "isFavorite";
type Change = { field: Field; value: boolean; id: string; request: symbol };
type Pending = Map<string, Change>;

// Keep filtering and selection on persisted rows until the write succeeds.
// A newer click supersedes the previous preview for the same item and field.
export function useStatusPreview(items: LibraryItem[]) {
  const [pending, setPending] = useState<Pending>(() => new Map());
  const preview = useCallback((field: Field, rows: LibraryItem[], value: boolean) => {
    const request = Symbol();
    setPending((current) => {
      const next = new Map(current);
      for (const row of rows) {
        if (field === "isRead" && row.kind !== "article") continue;
        next.set(field + row.id, { field, value, id: row.id, request });
      }
      return next;
    });
    return () =>
      setPending((current) => {
        const next = new Map(current);
        for (const [key, entry] of current) if (entry.request === request) next.delete(key);
        return next;
      });
  }, []);

  useEffect(() => {
    setPending((current) => {
      if (!current.size) return current;
      const byId = new Map(items.map((item) => [item.id, item]));
      const next = new Map(current);
      for (const [key, { field, value, id }] of current) {
        const item = byId.get(id);
        if (!item || !!item[field] === value) next.delete(key);
      }
      return next.size === current.size ? current : next;
    });
  }, [items]);

  const display = useCallback(
    (item: LibraryItem) => {
      if (!pending.size) return item;
      const read = pending.get("isRead" + item.id);
      const star = pending.get("isFavorite" + item.id);
      return read || star ? { ...item, isRead: read?.value ?? item.isRead, isFavorite: star?.value ?? item.isFavorite } : item;
    },
    [pending],
  );
  return { preview, display };
}
