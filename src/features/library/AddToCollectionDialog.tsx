import { OptionMatch } from "@/src/components/ui/OptionMatch";
import { Button } from "@/src/components/ui/Button";
import { FolderIcon } from "@/src/components/ui/icons";
import { useToast } from "@/src/components/ui/Toast";
import { inspirationRepository } from "@/src/db/repository";
import type { LibraryItem, CollectionMembership } from "@/src/domain/inspiration";
import { PopoverDialog } from "@/src/components/ui/Menu";
import { uniqueOption } from "@/src/components/ui/uniqueOption";
import { FolderPlusIcon } from "@/src/components/ui/icons";
import { useState } from "react";
import type { InspirationCollection } from "@/src/domain/inspiration";
import { CompactSearchField } from "@/src/components/ui/SearchField";
import { FacetFilterOption, FacetOptions } from "@/src/components/ui/FacetFilter";
import { Dialog, FormDialogFooter, FormDialogHeader, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { t, tf } from "@/src/i18n/ui";

interface AddToCollectionDialogProps {
  title: string;
  collections: InspirationCollection[];
  selectedIds: string[];
  counts?: Map<string, number>;
  total?: number;
  onClose: () => void;
  onSave: (changes: { addIds: string[]; removeIds: string[]; newName: string }) => Promise<void>;
}

export function SaveResultsMenu({
  items,
  collections,
  memberships,
}: {
  items: LibraryItem[];
  collections: InspirationCollection[];
  memberships: CollectionMembership[];
}) {
  const { showToast, showUndoToast } = useToast();
  const label = t("保存到灵感集");
  return (
    <PopoverDialog
      label={label}
      className="collection-picker-popover"
      trigger={
        <Button className="save-results" isDisabled={!items.length} size="sm" variant="ghost">
          <FolderIcon trigger="none" focusable="false" strokeWidth={1.2} aria-hidden="true" size={17} />
          {label}
        </Button>
      }
    >
      {(close) => {
        const ids = new Set(items.map((row) => row.id));
        const counts = new Map<string, number>();
        for (const row of memberships)
          if (ids.has(row.itemId)) counts.set(row.collectionId, (counts.get(row.collectionId) ?? 0) + 1);
        return (
          <AddToCollectionDialog
            compact
            title={tf("将 {count} 条收藏加入灵感集", { count: ids.size })}
            collections={collections}
            counts={counts}
            total={ids.size}
            selectedIds={collections.filter((row) => counts.get(row.id) === ids.size).map((row) => row.id)}
            onClose={close}
            onSave={async ({ addIds, newName }) => {
              const result = await inspirationRepository.batch([...ids], { kind: "join", collections: addIds, name: newName });
              const message = tf("新增 {added} 项，已有 {skipped} 项", { added: result.changed, skipped: result.skipped });
              if (result.changed)
                showUndoToast(message, {
                  onUndo: async () => {
                    try {
                      await result.undo();
                    } catch {
                      showToast(t("撤回失败"), { tone: "danger" });
                    }
                  },
                });
              else showToast(message, { tone: "info" });
            }}
          />
        );
      }}
    </PopoverDialog>
  );
}

export function AddToCollectionDialog({
  title,
  collections,
  selectedIds,
  counts,
  total,
  onClose,
  onSave,
  compact,
}: AddToCollectionDialogProps & { compact?: boolean }) {
  const [initialSelection] = useState(selectedIds);
  const [selected, setSelected] = useState(initialSelection);

  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const [query, setQuery] = useState("");
  const [newName, setNewName] = useState("");
  const term = query.trim();
  const matches = collections.filter((row) => row.name.toLocaleLowerCase().includes(term.toLocaleLowerCase()));
  const canCreate = term && !newName && uniqueOption(collections, term) === undefined;
  const save = async (dismiss: () => void) => {
    const ids = selected;
    const name = newName;
    if (pending) return;
    if ((counts || !initialSelection.length) && !name.trim() && !ids.some((id) => !initialSelection.includes(id))) {
      setError(t("请选择或新建灵感集"));
      return;
    }
    setPending(true);
    setError("");
    try {
      await onSave({
        addIds: ids.filter((id) => !initialSelection.includes(id)),
        removeIds: initialSelection.filter((id) => !ids.includes(id)),
        newName: name,
      });
      dismiss();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("未能加入灵感集，请重试。"));
      setPending(false);
    }
  };

  const form = (close: () => void) => (
    <form
      onKeyDownCapture={(event) => {
        if (!compact || pending || event.key !== "Escape" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        if (query) setQuery("");
        else close();
      }}
      onSubmit={(event) => {
        event.preventDefault();
        void save(close);
      }}
    >
      {!compact && (
        <FormDialogHeader
          icon="folder-plus"
          title={t("加入灵感集")}
          description={title}
          onClose={close}
          closeLabel={t("关闭")}
          isDisabled={pending}
        />
      )}
      <div className="form-dialog-body collection-picker-body">
        {compact && <strong>{title}</strong>}
        <CompactSearchField
          className="facet-filter-search"
          iconSize={15}
          autoFocus={!compact}
          aria-label={t("搜索灵感集")}
          placeholder={t("搜索灵感集")}
          clearLabel={t("清除")}
          value={query}
          onChange={setQuery}
          isDisabled={pending}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (!event.nativeEvent.isComposing && canCreate) {
                setNewName(term);
                setQuery("");
                setError("");
              }
            }
          }}
        />
        <FacetOptions query={query} label={t("所有灵感集")}>
          {canCreate && (
            <Button
              type="button"
              className="collection-create"
              variant="ghost"
              isDisabled={pending}
              onPress={() => {
                setNewName(term);
                setQuery("");
                setError("");
              }}
            >
              <FolderPlusIcon size={16} />
              <OptionMatch text={tf("新建并加入「{name}」", { name: term })} query={term} />
            </Button>
          )}
          {newName && (
            <FacetFilterOption
              label={tf("新建并加入「{name}」", { name: newName })}
              isSelected
              isDisabled={pending}
              onChange={() => setNewName("")}
            />
          )}
          {matches.map((row) => (
            <FacetFilterOption
              key={row.id}
              label={
                <>
                  <OptionMatch text={row.name} query={term} />
                  {counts?.has(row.id) && (
                    <small>
                      {" "}
                      · {counts.get(row.id) === total ? t("已全部加入") : tf("已有 {count} 项", { count: counts.get(row.id)! })}
                    </small>
                  )}
                </>
              }
              isSelected={selected.includes(row.id)}
              isDisabled={pending || Boolean(counts && initialSelection.includes(row.id))}
              onChange={(checked) => {
                setSelected((old) => (checked ? [...old, row.id] : old.filter((id) => id !== row.id)));
                setError("");
              }}
            />
          ))}
          {!matches.length && !canCreate && !newName && <p className="facet-filter-empty">{t("没有匹配的选项")}</p>}
        </FacetOptions>
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <FormDialogFooter onCancel={close} isSubmitDisabled={compact && !newName && !selected.some(id => !initialSelection.includes(id))} submitLabel={t(compact ? "保存" : "加入")} isPending={pending} />
    </form>
  );
  if (compact) return form(onClose);
  return (
    <ModalOverlay
      className="detail-overlay"
      isOpen
      isDismissable={!pending}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Modal className="form-modal library-picker-modal">
        <Dialog className="form-dialog" aria-label={t("加入灵感集")}>
          {({ close }) => form(close)}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
