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

export function AddToCollectionDialog({
  title,
  collections,
  selectedIds,
  counts,
  total,
  onClose,
  onSave,
}: AddToCollectionDialogProps) {
  const [initialSelection] = useState(selectedIds);
  const [selected, setSelected] = useState(initialSelection);

  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const save = async (draft: string) => {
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
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("未能加入灵感集，请重试。"));
      setPending(false);
    }
  };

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
          {({ close }) => (
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void save(String(new FormData(event.currentTarget).get("draft") ?? "").trim());
              }}
            >
              <FormDialogHeader
                icon={<FolderPlusIcon size={20} />}
                title={t("加入灵感集")}
                description={title}
                onClose={close}
                closeLabel={t("关闭")}
                isDisabled={pending}
              />
              <div className="form-dialog-body">
                <TagInput
                  collections
                  placement="inline" inputName="draft"
                  label={t("加入灵感集")}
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
                  onChange={(ids) => { setSelected(ids); setError(""); }}
                  autoFocus
                />
                {error ? (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
              <FormDialogFooter onCancel={close} submitLabel={t(counts ? "添加" : "完成")} isPending={pending} />
            </form>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
