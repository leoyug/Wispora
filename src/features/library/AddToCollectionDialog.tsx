import { RiFolderAddLine } from "@remixicon/react";
import { useState } from "react";
import type { InspirationCollection } from "@/src/domain/inspiration";
import { Button } from "@/src/components/ui/Button";
import { Checkbox, CheckboxField, CheckboxGroup } from "@/src/components/ui/Checkbox";
import { Field } from "@/src/components/ui/Field";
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
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const save = async () => {
    if (pending) return;
    if (counts && !name.trim() && !selected.some((id) => !initialSelection.includes(id))) {
      setError(t("请选择或新建灵感集"));
      return;
    }
    setPending(true);
    setError("");
    try {
      await onSave({
        addIds: selected.filter((id) => !initialSelection.includes(id)),
        removeIds: initialSelection.filter((id) => !selected.includes(id)),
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
                void save();
              }}
            >
              <FormDialogHeader
                icon={<RiFolderAddLine size={20} />}
                title={t("加入灵感集")}
                description={title}
                onClose={close}
                closeLabel={t("关闭")}
                isDisabled={pending}
              />
              <div className="form-dialog-body">
                {collections.length ? (
                  <CheckboxGroup label={t("已有灵感集")} value={selected} onChange={setSelected}>
                    <div className="checkbox-group-options collection-picker-options">
                      {collections.map((collection) => (
                        <CheckboxField
                          key={collection.id}
                          value={collection.id}
                          isDisabled={pending || (!!counts && initialSelection.includes(collection.id))}
                        >
                          <Checkbox>
                            {collection.name}
                            {counts?.has(collection.id) && (
                              <small>
                                {" "}
                                ·{" "}
                                {counts.get(collection.id) === total
                                  ? t("已全部加入")
                                  : tf("已有 {count} 项", { count: counts.get(collection.id)! })}
                              </small>
                            )}
                          </Checkbox>
                        </CheckboxField>
                      ))}
                    </div>
                  </CheckboxGroup>
                ) : (
                  <p className="collection-picker-empty">{t("还没有灵感集，先新建一个。")}</p>
                )}
                <Field
                  label={t("新建灵感集")}
                  value={name}
                  onChange={setName}
                  placeholder={t("输入名称后保存")}
                  autoFocus={!collections.length}
                />
                {error ? (
                  <p className="form-error" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
              <FormDialogFooter onCancel={close} submitLabel={t("完成")} isPending={pending} />
            </form>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
