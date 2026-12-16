import { useRef, useState } from "react";
import {
  RiArchiveLine,
  RiBookmarkFill,
  RiBookmarkLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiFolderAddLine,
  RiFolderReduceLine,
  RiPriceTag3Line,
} from "@remixicon/react";
import { Button } from "@/src/components/ui/Button";
import { CheckboxIndicator } from "@/src/components/ui/CheckboxIndicator";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { Dialog, FormDialogFooter, FormDialogHeader, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { TagInput } from "@/src/components/ui/TagInput";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { useToast } from "@/src/components/ui/Toast";
import { getReadStatusAction } from "@/src/components/inspiration/ReadStatusButton";
import { inspirationRepository as repo, type BatchAction } from "@/src/db/repository";
import type { CollectionMembership, InspirationCollection, LibraryItem, Tag } from "@/src/domain/inspiration";
import { t, tf } from "@/src/i18n/ui";
import { openBackgroundPages } from "@/src/lib/generalPreferences";
import { AddToCollectionDialog } from "./AddToCollectionDialog";
import type { useBatchSelection } from "./useBatchSelection";

export function links(items: LibraryItem[], markdown = false) {
  return items
    .map(({ title, url }) => (markdown ? "[" + title.replace(/[\\[\]]/g, "\\$&").replace(/\s+/g, " ") + "](<" + url + ">)" : url))
    .join("\n");
}

export function usePageOpener() {
  const [pending, setPending] = useState<string[]>([]);
  const running = useRef(false);
  const { showToast } = useToast();
  const run = async (urls: string[]) => {
    if (running.current) return;
    running.current = true;
    try {
      const opened = await openBackgroundPages(urls);
      showToast(tf("已打开 {opened} / {total} 个页面", { opened, total: urls.length }), {
        tone: opened === urls.length ? "success" : "warning",
      });
    } finally {
      running.current = false;
    }
  };
  return {
    open: (items: LibraryItem[]) => {
      const urls = items.map((row) => row.url);
      if (urls.length > 10) setPending(urls);
      else void run(urls);
    },
    confirm: (
      <ConfirmDialog
        isOpen={pending.length > 0}
        title={t("打开全部页面")}
        description={tf("将在后台打开 {count} 个页面，继续吗？", { count: pending.length })}
        variant="primary"
        confirmLabel={t("打开")}
        onClose={() => setPending([])}
        onConfirm={() => run(pending)}
      />
    ),
  };
}

interface Props {
  preview: ReturnType<typeof import("./useStatusPreview").useStatusPreview>["preview"];
  batch: ReturnType<typeof useBatchSelection>;
  count: number;
  collections: InspirationCollection[];
  memberships: CollectionMembership[];
  collectionId?: string;
  tags: Tag[];
  copy: (text: string) => Promise<void>;
  open: (items: LibraryItem[]) => void;
}

export function BatchToolbar({ preview, batch, count, collections, memberships, collectionId, tags, copy, open }: Props) {
  const { selected, busy, setBusy } = batch;
  const [dialog, setDialog] = useState<"join" | "tags" | "delete" | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const lock = useRef(false);
  const { showToast, showUndoToast } = useToast();
  const close = () => {
    setDialog(null);
    setNames([]);
  };
  const submit = async (action: BatchAction, propagate = false) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    const rollback =
      action.kind === "read" || action.kind === "star"
        ? preview(action.kind === "read" ? "isRead" : "isFavorite", selected, action.value)
        : undefined;
    try {
      const result = await repo.batch(
        selected.map((row) => row.id),
        action,
      );
      if (!result.changed) rollback?.();
      const message =
        action.kind === "read"
          ? t(action.value ? "已标为已读" : "已标为未读")
          : action.kind === "star"
            ? t(action.value ? "已标为星标" : "已取消星标")
            : action.kind === "join"
              ? tf("新增 {added} 项，已有 {skipped} 项", { added: result.changed, skipped: result.skipped })
              : tf(
                  action.kind === "delete"
                    ? "已删除 {count} 项收藏"
                    : action.kind === "archive"
                      ? "已归档 {count} 项收藏"
                      : action.kind === "remove"
                        ? "已从灵感集移出 {count} 项收藏"
                        : "已为 {count} 项收藏添加标签",
                  { count: result.changed },
                );
      if (result.changed)
        showUndoToast(message, {
          onUndo: async () => {
            try {
              await result.undo();
              rollback?.();
            } catch {
              showToast(t("撤回失败"), { tone: "danger" });
            }
          },
        });
      else showToast(message, { tone: "info" });
      close();
    } catch {
      rollback?.();
      const error = t("操作失败，请重试");
      if (propagate) throw new Error(error);
      showToast(error, { tone: "danger" });
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const n = selected.length;
  const disabled = busy || !n;
  const full = !!n && n === count;
  const articles = selected.filter((row) => row.kind === "article");
  const read = !!articles.length && articles.every((row) => row.isRead);
  const readAction = getReadStatusAction(read);
  const starred = !!n && selected.every((row) => row.isFavorite);
  const summary = tf("已选择 {count} 项", { count: n });
  const button = (label: string, icon: React.ReactNode, press: () => void, unavailable = false, danger = false) => (
    <Tooltip content={label} placement="bottom">
      <Button
        variant={danger ? "dangerGhost" : "secondary"}
        size="icon"
        aria-label={label}
        isDisabled={disabled || unavailable}
        onPress={press}
      >
        {icon}
      </Button>
    </Tooltip>
  );
  const counts = new Map<string, number>();
  if (dialog === "join")
    for (const row of memberships)
      if (batch.ids?.has(row.itemId)) counts.set(row.collectionId, (counts.get(row.collectionId) ?? 0) + 1);
  return (
    <>
      <div className="batch-row">
        <Button
          variant="ghost"
          className="batch-all"
          aria-pressed={full || (n ? "mixed" : false)}
          aria-label={t("全选当前结果")}
          isDisabled={busy || !count}
          onPress={() => batch.all(!full)}
        >
          <CheckboxIndicator isSelected={full} isIndeterminate={!!n && !full} />
          <span aria-live="polite">{summary}</span>
        </Button>
        <div className="batch-actions">
          {button(t("打开网页"), <RiExternalLinkLine />, () => open(selected))}
          <Menu>
            <Button variant="secondary" size="icon" aria-label={t("复制")} isDisabled={disabled}>
              <RiFileCopyLine />
            </Button>
            <MenuContent aria-label={t("复制")} placement="bottom end">
              <MenuItem className="copy-option" onAction={() => void copy(links(selected))}>
                {t("复制链接")}
              </MenuItem>
              <MenuItem className="copy-option" onAction={() => void copy(links(selected, true))}>
                {t("复制为 Markdown")}
              </MenuItem>
            </MenuContent>
          </Menu>
          {button(t("加入灵感集"), <RiFolderAddLine />, () => setDialog("join"))}
          {button(t("添加标签"), <RiPriceTag3Line />, () => setDialog("tags"))}
          {button(
            t(starred ? "取消星标" : "添加星标"),
            starred ? <RiBookmarkFill /> : <RiBookmarkLine />,
            () => void submit({ kind: "star", value: !starred }),
          )}
          {button(readAction.label, readAction.icon, () => void submit({ kind: "read", value: !read }), !articles.length)}
          {button(t("归档"), <RiArchiveLine />, () => void submit({ kind: "archive" }))}
          {collectionId && button(t("从此灵感集移除"), <RiFolderReduceLine />, () => void submit({ kind: "remove", collectionId }))}
          {button(t("删除"), <RiDeleteBinLine />, () => setDialog("delete"), false, true)}
        </div>
        <Button variant="ghost" isDisabled={busy} onPress={batch.exit}>
          <RiCloseLine size={16} />
          {t("退出多选")}
        </Button>
      </div>
      {dialog === "join" && (
        <AddToCollectionDialog
          title={summary}
          collections={collections}
          counts={counts}
          total={n}
          selectedIds={collections.filter((row) => counts.get(row.id) === n).map((row) => row.id)}
          onClose={close}
          onSave={({ addIds, newName }) => submit({ kind: "join", collections: addIds, name: newName }, true)}
        />
      )}
      {dialog === "tags" && (
        <ModalOverlay
          className="detail-overlay"
          isOpen
          isDismissable={!busy}
          onOpenChange={(value) => {
            if (!value) close();
          }}
        >
          <Modal className="form-modal">
            <Dialog className="form-dialog" aria-label={t("添加标签")}>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  const draft = String(new FormData(event.currentTarget).get("draft") ?? "").trim();
                  if (names.length || draft) void submit({ kind: "tags", names: draft ? [...names, draft] : names });
                  else showToast(t("请选择或输入标签"), { tone: "info" });
                }}
              >
                <FormDialogHeader
                  title={t("添加标签")}
                  description={summary}
                  icon={<RiPriceTag3Line />}
                  onClose={close}
                  closeLabel={t("关闭")}
                  isDisabled={busy}
                />
                <div className="form-dialog-body">
                  <TagInput inputName="draft" label={t("添加标签")} options={tags} tags={names} onChange={setNames} autoFocus />
                </div>
                <FormDialogFooter onCancel={close} submitLabel={t("添加")} isPending={busy} />
              </form>
            </Dialog>
          </Modal>
        </ModalOverlay>
      )}
      <ConfirmDialog
        isOpen={dialog === "delete"}
        title={tf("删除选中的 {count} 项收藏？", { count: n })}
        description={t("这些收藏也会从所有灵感集中移除。")}
        confirmLabel={t("删除")}
        onClose={close}
        onConfirm={() => submit({ kind: "delete" })}
      />
    </>
  );
}
