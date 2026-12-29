import Lock from "kubai-icons-react/line/icons/lock";
import Trash from "kubai-icons-react/line/icons/trash";
import Globe from "kubai-icons-react/icons/globe";
import FileText from "kubai-icons-react/icons/file-text";
import UserCheck from "kubai-icons-react/icons/user-check";
import Folder from "kubai-icons-react/icons/folder";
import FolderPlus from "kubai-icons-react/icons/folder-plus";
import Tags from "kubai-icons-react/icons/tags";
import Bookmark from "kubai-icons-react/icons/bookmark";
import Archive from "kubai-icons-react/icons/archive";
import Shield from "kubai-icons-react/icons/shield";
import Pencil from "kubai-icons-react/icons/pencil";
import { Button, CloseButton } from "./Button";
import { t } from "@/src/i18n/ui";
import type { ComponentProps, ReactNode } from "react";
import {
  Dialog as AriaDialog,
  Heading as AriaHeading,
  Modal as AriaModal,
  ModalOverlay as AriaModalOverlay,
} from "react-aria-components";
import { cn } from "@/src/lib/cn";

// Intent UI modal anatomy, adapted to Wispora's existing class-based tokens.
// https://intentui.com/docs/components/overlays/modal
export function ModalOverlay(props: ComponentProps<typeof AriaModalOverlay>) {
  const { className, ...rest } = props;
  return <AriaModalOverlay data-slot="modal-overlay" className={typeof className === "function" ? (values) => cn("t-modal-overlay", className(values)) : cn("t-modal-overlay", className)} {...rest} />;
}

export function Modal(props: ComponentProps<typeof AriaModal>) {
  const { className, ...rest } = props;
  return <AriaModal data-slot="modal" className={typeof className === "function" ? (values) => cn("t-modal", className(values)) : cn("t-modal", className)} {...rest} />;
}

export function Dialog(props: ComponentProps<typeof AriaDialog>) {
  return <AriaDialog data-slot="dialog" {...props} />;
}

export function DialogTitle(props: ComponentProps<typeof AriaHeading>) {
  return <AriaHeading data-slot="dialog-title" slot="title" {...props} />;
}

const formIcons = {
  lock: [Lock, "var(--color-content-collection-blue)"],
  trash: [Trash, "var(--color-feedback-error-content)"],
  "globe": [Globe, "var(--color-content-collection-blue)"],
  "file-text": [FileText, "var(--color-content-collection-orange)"],
  "user-check": [UserCheck, "var(--color-content-collection-green)"],
  "folder": [Folder, "var(--color-content-collection-blue)"],
  "folder-plus": [FolderPlus, "var(--color-content-collection-blue)"],
  "tags": [Tags, "var(--color-content-collection-violet)"],
  "bookmark": [Bookmark, "var(--color-content-collection-orange)"],
  "archive": [Archive, "var(--color-content-collection-blue)"],
  "shield": [Shield, "var(--color-content-collection-green)"],
  "pencil": [Pencil, "var(--color-content-collection-orange)"],
} as const;

/** Shared fixed header and action bar; the caller owns the form and scroll body. */
export function FormDialogHeader({ title, description, icon, onClose, closeLabel, isDisabled }: { title: ReactNode; description: string; icon: keyof typeof formIcons; onClose: () => void; closeLabel: string; isDisabled?: boolean }) {
  const [Icon, color] = formIcons[icon];
  return (
    <header className="form-dialog-header">
      <div className="form-dialog-icon">
        <Icon size={40} color={color} trigger="none" focusable="false" aria-hidden="true" />
      </div>
      <div><DialogTitle>{title}</DialogTitle><p>{description}</p></div>
      <CloseButton label={closeLabel} disabled={isDisabled} onClose={onClose} />
    </header>
  );
}

export function FormDialogFooter({ onCancel, submitLabel, raisedVariant = "raisedPrimary", isPending = false, isSubmitDisabled = false }: { onCancel: () => void; submitLabel: string; raisedVariant?: "raisedPrimary" | "raisedContrast"; isPending?: boolean; isSubmitDisabled?: boolean }) {
  return <footer className="form-dialog-footer"><Button type="button" variant="ghost" isDisabled={isPending} onPress={onCancel}>{t("取消")}</Button><Button type="submit" variant="primary" raisedVariant={raisedVariant} isDisabled={isPending || isSubmitDisabled}>{submitLabel}</Button></footer>;
}
