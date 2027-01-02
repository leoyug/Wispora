import { useLiveQuery } from "dexie-react-hooks";
import { useToast } from "@/src/components/ui/Toast";
import { inspirationRepository as repo } from "@/src/db/repository";
import { DetailDialog } from "@/src/features/library/DetailDialog";
import { t } from "@/src/i18n/ui";
import type { ExtensionRequest } from "@/src/capture/types";

export function DigestItemDetail({ id, close, settingsHost }: { id: string; close: () => void; settingsHost?: HTMLDivElement | null }) {
  const { showToast, showUndoToast } = useToast();
  const item = useLiveQuery(async () => (await repo.listLibraryItems()).find(row => row.id === id), [id]);
  const catalog = useLiveQuery(async () => {
    const [tags, collections, memberships] = await Promise.all([
      repo.listTags(), repo.listCollections(), repo.listMemberships(),
    ]);
    return { tags, collections, memberships };
  }, []);
  if (!item || !catalog || item.archivedAt) return null;

  const failed = () => showToast(t("操作失败，请重试"), { tone: "danger" });
  return (
    <DetailDialog
      settingsHost={settingsHost}
      settingsBackLabel={t("返回内容简报")}
      item={item}
      catalog={catalog}
      onClose={close}
      previous={false}
      following={false}
      onNavigate={() => {}}
      siteItemCount={0}
      onToggleFavorite={() => void repo.toggleFavorite(id).catch(failed)}
      onToggleRead={async () => {
        try {
          await repo.toggleArticleRead(id);
          return true;
        } catch {
          failed();
          return false;
        }
      }}
      onCopy={async url => {
        try {
          await navigator.clipboard.writeText(url);
          showToast(t("链接已复制"), { tone: "success" });
        } catch {
          showToast(t("复制链接失败"), { tone: "danger", description: t("请检查浏览器剪贴板权限后重试。") });
        }
      }}
      onUpdate={async input => {
        if (await repo.updateSavedItem(id, input)) {
          void browser.runtime.sendMessage({ type: "ai:process" } satisfies ExtensionRequest);
          showToast(t("内容类型已更改，AI 整理已重新排队"), { tone: "info" });
        } else showToast(t("修改已保存"), { tone: "success" });
      }}
      onRemove={async archive => {
        if (archive) {
          await repo.setArchived(id, true);
          showUndoToast(t("已归档收藏项"), {
            subject: item.title,
            onUndo: async () => { await repo.setArchived(id, false).catch(failed); },
          });
        } else {
          const deleted = await repo.deleteSavedItem(id);
          if (deleted) showUndoToast(t("已删除收藏项"), {
            subject: item.title,
            onUndo: async () => {
              try {
                if (!await repo.restoreSavedItem(deleted)) failed();
              } catch { failed(); }
            },
          });
        }
        close();
      }}
    />
  );
}
