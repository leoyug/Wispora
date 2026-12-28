import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/src/components/ui/Button";
import { Dialog, DialogTitle, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { t } from "@/src/i18n/ui";

interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  description: ReactNode;
  /** Render inside an existing controlled Modal without a second focus trap. */
  embedded?: boolean;
  variant?: "danger" | "primary";
  raisedVariant?: "raisedPrimary" | "raisedContrast";
  confirmLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}

export function ConfirmDialog({
  isOpen,
  embedded = false,
  variant = "danger",
  raisedVariant,
  title,
  description,
  confirmLabel = "删除",
  pendingLabel,
  cancelLabel = "取消",
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    if (!isOpen) setIsPending(false);
  }, [isOpen]);

  const confirm = async () => {
    setIsPending(true);
    try {
      await onConfirm();
      // The parent keeps an embedded review open when persistence fails.
      if (!embedded) onClose();
    } finally {
      setIsPending(false);
    }
  };

  const content = (
    <>
      <div className="confirm-copy">
        <DialogTitle>{title}</DialogTitle>
        {typeof description === "string" ? <p>{description}</p> : description}
      </div>
      <div className="confirm-actions">
        <Button variant="ghost" autoFocus isDisabled={isPending} onPress={onClose}>
          {t(cancelLabel)}
        </Button>
        <Button variant={variant} raisedVariant={variant === "danger" ? "raisedDanger" : raisedVariant} isDisabled={isPending} onPress={() => void confirm()}>
          {isPending ? pendingLabel ?? (variant === "danger" ? t("删除中…") : t("正在保存")) : t(confirmLabel)}
        </Button>
      </div>
    </>
  );
  if (embedded)
    return isOpen ? (
      <div className="confirm-overlay">
        <section className="confirm-modal" role="alertdialog" aria-label={title}>
          <div className="confirm-dialog">{content}</div>
        </section>
      </div>
    ) : null;

  return (
    <ModalOverlay
      className="confirm-overlay"
      isOpen={isOpen}
      isDismissable={!isPending}
      onOpenChange={(open) => !open && !isPending && onClose()}
    >
      <Modal className="confirm-modal">
        <Dialog className="confirm-dialog" role="alertdialog">
          {content}
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
