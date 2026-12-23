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
import { TagInput } from "@/src/components/ui/TagInput";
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
          <FolderIcon size={17} />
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

  const save = async (draft: string, dismiss: () => void) => {
    const exact = uniqueOption(collections, draft);
    if (exact === null) {
      setError(t("有多个同名灵感集，请从列表中选择。"));
      return;
    }
    const ids = selected.filter((id) => !id.startsWith("new:"));
    if (exact && !ids.includes(exact)) ids.push(exact);
    const name = selected.find((id) => id.startsWith("new:"))?.slice(4) ?? (exact ? "" : draft);
    if (pending) return;
    if (counts && !name.trim() && !ids.some((id) => !initialSelection.includes(id))) {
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
      onSubmit={(event) => {
        event.preventDefault();
        void save(String(new FormData(event.currentTarget).get("draft") ?? "").trim(), close);
      }}
    >
      {!compact && (
        <FormDialogHeader
          icon={<FolderPlusIcon size={20} />}
          title={t("加入灵感集")}
          description={title}
          onClose={close}
          closeLabel={t("关闭")}
          isDisabled={pending}
        />
      )}
      <div className="form-dialog-body">
        <TagInput
          collections
          placement="inline"
          inputName="draft"
          label={compact ? title : t("加入灵感集")}
          tags={selected}
          locked={counts ? initialSelection : undefined}
          options={collections.map((row) => ({
            ...row,
            hint: counts?.has(row.id)
              ? counts.get(row.id) === total
                ? t("已全部加入")
                : tf("已有 {count} 项", { count: counts.get(row.id)! })
              : undefined,
          }))}
          onChange={(ids) => {
            setSelected(ids);
            setError("");
          }}
          autoFocus
        />
        {error ? (
          <p className="form-error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
      <FormDialogFooter onCancel={close} submitLabel={t(compact ? "保存" : "加入")} isPending={pending} />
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
      <Modal className="form-modal">
        <Dialog className="form-dialog" aria-label={t("加入灵感集")}>
          {({ close }) => form(close)}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
