import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useState } from "react";
import type { Tag } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";
import { Dialog, FormDialogFooter, FormDialogHeader, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { TagInput } from "@/src/components/ui/TagInput";
import { useToast } from "@/src/components/ui/Toast";

interface TagDialogProps {
  summary: string;
  tags: Tag[];
  initialNames?: string[];
  close: () => void;
  onSave: (names: string[]) => Promise<void>;
}

export function TagDialog({ summary, tags, initialNames, close, onSave }: TagDialogProps) {
  const editing = initialNames !== undefined;
  const title = editing ? t("编辑标签") : t("添加标签");
  const [names, setNames] = useState(initialNames ?? []);
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();
  return (
    <ModalOverlay
      className="detail-overlay"
      isOpen
      isDismissable={!busy}
      onOpenChange={(value) => {
        if (!value) close();
      }}
    >
      <Modal className="form-modal library-picker-modal">
        <Dialog className="form-dialog" aria-label={title}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (busy) return;
              const draft = String(new FormData(event.currentTarget).get("draft") ?? "").trim();
              const values = draft ? [...new Set([...names, draft])] : names;
              if (!editing && !values.length) return showToast(t("请选择或输入标签"), { tone: "info" });
              setBusy(true);
              void onSave(values).catch(() => {
                showToast(t("保存失败，请稍后重试。"), { tone: "danger" });
              }).finally(() => setBusy(false));
            }}
          >
            <FormDialogHeader
              title={title}
              description={summary}
              icon="tags"
              onClose={close}
              closeLabel={t("关闭")}
              isDisabled={busy}
            />
            <ScrollArea orientation="vertical" viewportProps={{ className: "form-dialog-body" }}>
              <TagInput placement="inline" inputName="draft" label={editing ? t("标签") : title} options={tags} tags={names} onChange={setNames} autoFocus />
            </ScrollArea>
            <FormDialogFooter onCancel={close} submitLabel={editing ? t("保存") : t("添加")} isPending={busy} />
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
