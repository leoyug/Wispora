import { TagDialog } from "./TagDialog";
import { useRef, useState } from "react";
import {
  ArchiveIcon,
  TagsIcon,
  CloseIcon,
  CopyIcon,
  ExternalLinkIcon,
  FolderPlusIcon,
  MinusCircleIcon,
  TrashIcon,
} from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { Checkbox, CheckboxField } from "@/src/components/ui/Checkbox";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { Menu, MenuContent, MenuItem } from "@/src/components/ui/Menu";
import { Tooltip } from "@/src/components/ui/Tooltip";
import { useToast } from "@/src/components/ui/Toast";
import { FavoriteArt, useFavoriteFeedback } from "@/src/components/inspiration/FavoriteButton";
import { ReadStatusIcon, getReadStatusAction } from "@/src/components/inspiration/ReadStatusButton";
import { inspirationRepository as repo, type BatchAction } from "@/src/db/repository";
import type { CollectionMembership, InspirationCollection, LibraryItem, Tag } from "@/src/domain/inspiration";
import { t, tf } from "@/src/i18n/ui";
import { openPages,orderedPages,type Page } from "@/src/lib/windowTabs";
import { FormCheckbox } from "@/src/components/ui/FormCheckbox";
import { AddToCollectionDialog } from "./AddToCollectionDialog";
import type { useBatchSelection } from "./useBatchSelection";

export function links(items: LibraryItem[], markdown = false) {
  return items
    .map(({ title, url }) => (markdown ? "[" + title.replace(/[\\[\]]/g, "\\$&").replace(/\s+/g, " ") + "](<" + url + ">)" : url))
    .join("\n");
}

export function usePageOpener() {
  const [pending,setPending]=useState<Page[]>([]);
  const [newWindow,setNewWindow]=useState(false);
  const [restore,setRestore]=useState(false);
  const {showToast}=useToast();
  const run=async()=>{
    const {failed,groupFailed}=await openPages(pending,newWindow,restore);
    showToast(tf("已打开 {opened} / {total} 个页面",{opened:pending.length-failed.length,total:pending.length}),{
      tone:failed.length||groupFailed?"warning":"success",
      description:groupFailed?t("部分标签页未能恢复分组。"):undefined,
      action:failed.length?{label:t("重试"),onPress:()=>setPending(failed)}:undefined,
    });
  };
  return {
    open:(items:LibraryItem[],members:CollectionMembership[]=[])=>{
      const pages=orderedPages(items,members);
      setNewWindow(false);
      setRestore(pages.some(p=>p.tab?.group));
      setPending(pages);
    },
    confirm:<ConfirmDialog isOpen={!!pending.length} title={t("打开全部页面")}
      description={<><p>{tf("即将打开 {count} 个页面。",{count:pending.length})}</p>
      <FormCheckbox label={t("在新窗口打开")} isSelected={newWindow} onChange={setNewWindow}/>
      {pending.some(p=>p.tab?.group)&&<FormCheckbox label={t("恢复标签页组")} isSelected={restore} onChange={setRestore}/>}</>}
      variant="primary" confirmLabel={t("打开")} onClose={()=>setPending([])} onConfirm={run}/>
  };
}

interface Props {
  display: ReturnType<typeof import("./useStatusPreview").useStatusPreview>["display"];
  preview: ReturnType<typeof import("./useStatusPreview").useStatusPreview>["preview"];
  batch: ReturnType<typeof useBatchSelection>;
  count: number;
  collections: InspirationCollection[];
  memberships: CollectionMembership[];
  collectionId?: string;
  tags: Tag[];
  copy: (text: string) => Promise<void>;
  open: (items: LibraryItem[], members?:CollectionMembership[]) => void;
}

export function BatchToolbar({ display, preview, batch, count, collections, memberships, collectionId, tags, copy, open }: Props) {
  const { selected, busy, setBusy } = batch;
  const [dialog, setDialog] = useState<"join" | "tags" | "delete" | null>(null);
  const lock = useRef(false);
  const favoriteFeedback = useFavoriteFeedback();
  const { showToast, showUndoToast } = useToast();
  const close = () => {
    setDialog(null);
  };
  const submit = async (action: BatchAction, propagate = false) => {
    if (lock.current) return;
    lock.current = true;
    if (action.kind === "star") favoriteFeedback.play(action.value);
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
  const read = !!articles.length && articles.every((row) => display(row).isRead);
  const readAction = getReadStatusAction(read);
  const starred = !!n && selected.every((row) => display(row).isFavorite);
  const summary = full
    ? tf("已全选 {count} 项", { count })
    : n ? tf("已选择 {selected} / {count} 项", { selected: n, count })
    : t("多选中，点击空白处退出");
  const button = (label: string, icon: React.ReactNode, press: () => void, unavailable = false, className?: string) => (
    <Tooltip content={label} placement="bottom">
      <Button
        variant="secondary"
        className={className}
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
        <div className="batch-all">
          <CheckboxField isSelected={full} isIndeterminate={!!n && !full} isDisabled={busy || !count}
            onChange={() => batch.all(!full)} aria-label={t("全选当前结果")}>
            <Checkbox aria-label={t("全选当前结果")} />
          </CheckboxField>
          <span aria-live="polite">{summary}</span>
        </div>
        {n > 0 && <div className="batch-actions" aria-busy={busy}>
          {button(t("打开网页"), <ExternalLinkIcon />, () => open(selected,memberships.filter(m=>m.collectionId===collectionId)))}
          <Menu>
            <Button variant="secondary" size="icon" aria-label={t("复制")} isDisabled={disabled}>
              <CopyIcon />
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
          {button(t("加入灵感集"), <FolderPlusIcon />, () => setDialog("join"))}
          {button(t("添加标签"), <TagsIcon />, () => setDialog("tags"))}
          {button(
            t(starred ? "取消星标" : "添加星标"),
            <FavoriteArt ref={favoriteFeedback.art} isFavorite={starred} />,
            () => void submit({ kind: "star", value: !starred }),
          )}
          {button(readAction.label, <ReadStatusIcon isRead={read} size={20} />, () => void submit({ kind: "read", value: !read }), !articles.length)}
          {button(t("归档"), <ArchiveIcon />, () => void submit({ kind: "archive" }))}
          {collectionId && button(t("从此灵感集移除"), <MinusCircleIcon />, () => void submit({ kind: "remove", collectionId }))}
          {button(t("删除"), <TrashIcon />, () => setDialog("delete"), false, "batch-delete")}
        </div>}
        <Button variant={n ? "ghost" : "soft"} isDisabled={busy} onPress={batch.exit}>
          <CloseIcon size={18} />
          {t("退出多选")}
          {!n && <kbd>Esc</kbd>}
        </Button>
      </div>
      {dialog === "join" && (
        <AddToCollectionDialog
          title={tf("将 {count} 条收藏加入灵感集", { count: n })}
          collections={collections}
          counts={counts}
          total={n}
          selectedIds={collections.filter((row) => counts.get(row.id) === n).map((row) => row.id)}
          onClose={close}
          onSave={({ addIds, newName }) => submit({ kind: "join", collections: addIds, name: newName }, true)}
        />
      )}
      {dialog === "tags" && (
        <TagDialog summary={tf("为 {count} 条收藏添加标签", { count: n })} tags={tags} close={close} onSave={(names) => submit({ kind: "tags", names }, true)} />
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
