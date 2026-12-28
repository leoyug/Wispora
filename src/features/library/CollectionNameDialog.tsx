import { ScrollArea } from "@/src/components/ui/ScrollArea";
import { useState } from "react";
import { Field } from "@/src/components/ui/Field";
import { Dialog, FormDialogFooter, FormDialogHeader, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { t } from "@/src/i18n/ui";

interface CollectionNameDialogProps {
  title: string;
  description: string;
  initialName?: string;
  submitLabel: string;
  onClose: () => void;
  onSubmit: (name: string) => Promise<void>;
}

export function CollectionNameDialog({ title, description, initialName = "", submitLabel, onClose, onSubmit }: CollectionNameDialogProps) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async () => {
    setPending(true);
    setError("");
    try {
      await onSubmit(name);
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? t(cause.message) : t("未能保存灵感集，请重试。"));
      setPending(false);
    }
  };

  return (
    <ModalOverlay className="detail-overlay" isOpen isDismissable={!pending} onOpenChange={(open) => { if (!open) onClose(); }}>
      <Modal className="form-modal">
        <Dialog className="form-dialog" aria-label={title}>
          {({ close }) => (
            <form onSubmit={(event) => { event.preventDefault(); void submit(); }}>
              <FormDialogHeader icon="folder" title={title} description={description} onClose={close} closeLabel={t("关闭")} isDisabled={pending} />
              <ScrollArea orientation="vertical" viewportProps={{ className: "form-dialog-body" }}>
                <Field label={t("名称")} value={name} onChange={setName} autoFocus />
                {error ? <p className="form-error" role="alert">{error}</p> : null}
              </ScrollArea>
              <FormDialogFooter onCancel={close} submitLabel={submitLabel} isPending={pending} />
            </form>
          )}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
