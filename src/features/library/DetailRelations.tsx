import { OptionMatch } from "@/src/components/ui/OptionMatch";
import { FolderIcon, PlusIcon } from "@/src/components/ui/icons";
import { useState, useRef, useMemo } from "react";
import { inspirationRepository as repo } from "@/src/db/repository";
import type { LibraryItem, Tag, InspirationCollection, CollectionMembership } from "@/src/domain/inspiration";
import { t, tf } from "@/src/i18n/ui";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { FacetFilterOption } from "@/src/components/ui/FacetFilter";
import { useToast } from "@/src/components/ui/Toast";

export interface DetailCatalog {
  tags: Tag[];
  collections: InspirationCollection[];
  memberships: CollectionMembership[];
}

export function DetailRelations({
  catalog,
  item,
  folders = false,
}: {
  item: LibraryItem;
  catalog: DetailCatalog;
  folders?: boolean;
}) {
  const { tags, collections, memberships } = catalog;
  const data = useMemo(() => {
    if (!folders) return tags.map(({ name }) => ({ id: name, name, chosen: item.tags.includes(name) }));
    const selected = new Set(memberships.filter((m) => m.itemId === item.id).map((m) => m.collectionId));
    return collections.map(({ id, name }) => ({ id, name, chosen: selected.has(id) }));
  }, [folders, item.id, item.tags, tags, collections, memberships]);
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const { showToast, showUndoToast } = useToast();
  const title = folders ? t("灵感集") : t("标签");
  const clean = query.trim();
  const matches = data.filter((x) => x.name.toLowerCase().includes(clean.toLowerCase()));
  const exact = clean && matches.find((x) => folders ? x.name.toLowerCase() === clean.toLowerCase() : x.name === clean);
  if (exact) matches.unshift(...matches.splice(matches.indexOf(exact), 1));
  const create = clean && !exact;
  async function change(id: string, name: string, add: boolean) {
    if (folders && !add) return repo.batch([item.id], { kind: "remove", collectionId: id });
    if (folders)
      await repo.updateItemCollections(item.id, {
        addIds: id ? [id] : [],
        removeIds: [],
        newName: id ? "" : name,
      });
    else {
      const current = await repo.getSavedItem(item.id);
      if (!current) return;
      const names = new Map((await repo.listTags()).map((tag) => [tag.id, tag.name]));
      const tags = current.tagIds.flatMap((key) => names.get(key) ?? []);
      await repo.updateSavedItem(item.id, { tags: add ? [...new Set([...tags, name])] : tags.filter((tag) => tag !== name) });
    }
  }
  async function toggle(id: string, name: string, add: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      const removal = await change(id, name, add);
      if (removal && !removal.changed) return;
      if (!add)
        showUndoToast(folders ? t("已移出灵感集") : t("已移除标签"), {
          subject: name,
          onUndo: async () => {
            try {
              if (removal) await removal.undo();
              else await change(id, name, true);
            } catch {
              showToast(t("撤回失败，请稍后重试"), { tone: "danger" });
            }
          },
        });
      else setQuery("");
    } catch (error) {
      showToast(error instanceof Error ? t(error.message) : t("保存失败，请稍后重试。"), { tone: "danger" });
    } finally {
      setBusy(false);
      input.current?.focus({ preventScroll: true });
    }
  }
  return (
    <section className="wd-relations">
      <header>
        {title}
        <PopoverDialog
          placement="bottom start"
          label={title}
          className="facet-filter-popover"
          dialogClassName="facet-filter-dialog"
          trigger={
            <Button
              variant="ghost"
              size="icon"
              aria-label={folders ? t("加入灵感集") : t("添加标签")}
              onPress={() => setQuery("")}
            >
              <PlusIcon size={16} />
            </Button>
          }
        >
          {() => (
            <>
              <CompactSearchField
                className="facet-filter-search"
                iconSize={15}
                inputRef={input}
                autoFocus
                value={query}
                onChange={setQuery}
                placeholder={folders ? t("搜索灵感集") : t("搜索标签")}
                aria-label={title}
                onSubmit={() => {
                  if (!clean) {
                    const first = matches[0];
                    if (first && !first.chosen) void toggle(first.id, first.name, true);
                    return;
                  }
                  if (exact && !exact.chosen) void toggle(exact.id, exact.name, true);
                  else if (create) void toggle("", clean, true);
                }}
              />
              <div className="facet-filter-options relation-options">
                {create && (
                  <Button className="relation-create" variant="ghost" size="sm" isDisabled={busy} onPress={() => void toggle("", clean, true)}>
                    <OptionMatch text={folders ? tf("创建新灵感集“{name}”", { name: clean }) : t("创建新标签“") + clean + "”"} query={clean} />
                  </Button>
                )}
                {matches.map((x) => (
                  <FacetFilterOption
                    label={<OptionMatch text={x.name} query={clean} />}
                    key={x.id}
                    isSelected={x.chosen}
                    isDisabled={busy}
                    onChange={(add) => void toggle(x.id, x.name, add)}
                  />
                ))}
                {!create && !matches.length && <p className="facet-filter-empty">{t("没有匹配的选项")}</p>}
              </div>
            </>
          )}
        </PopoverDialog>
      </header>
      <div className="wd-badges">
        {data
          .filter((x) => x.chosen)
          .map((x) => (
            <Badge
              key={x.id}
              variant={folders ? "neutral" : "accent"}
              removable
              aria-label={tf("移除 {name}", { name: x.name })}
              onPress={() => void toggle(x.id, x.name, false)}
            >
              {folders && <FolderIcon size={16} aria-hidden="true" />}
              <span>{x.name}</span>
            </Badge>
          ))}
      </div>
    </section>
  );
}
