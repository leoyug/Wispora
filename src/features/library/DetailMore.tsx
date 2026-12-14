import {
  RiArchiveLine, RiCheckLine, RiCircleLine, RiContrastLine, RiDeleteBinLine, RiEarthLine,
  RiMoreLine, RiSparkling2Line, RiTextSnippet,
} from "@remixicon/react";
import { AnchoredContextMenu } from "@/src/components/ui/ContextMenu";
import { Button } from "@/src/components/ui/Button";
import { t } from "@/src/i18n/ui";
import type { LibraryItem, UpdateSavedItemInput } from "@/src/domain/inspiration";
export function DetailMore({
  item,
  hasSnapshot,
  aiBusy,
  action,
  update,
  showSite,
}: {
  item: LibraryItem;
  hasSnapshot: boolean;
  aiBusy: boolean;
  action: (key: string) => void;
  update: (input: UpdateSavedItemInput) => void;
  showSite?: () => void;
}) {
  const current = item.siteIconBackgroundOverride ?? "auto";
  const backgrounds = [
    { id: "auto", label: t("自动") },
    { id: "light", label: t("浅底") },
    { id: "dark", label: t("深底") },
  ] as const;
  return (
    <AnchoredContextMenu
      label={t("更多")}
      trigger={<Button variant="ghost" size="icon" aria-label={t("更多")}><RiMoreLine size={18} /></Button>}
      actions={[
        ...(hasSnapshot ? [{ id: "snapshot", label: t("查看快照"), icon: <RiTextSnippet size={16} />, onAction: () => action("snapshot") }] : []),
        { id: "ai", label: t("AI 整理"), icon: <RiSparkling2Line size={16} />, disabled: aiBusy, onAction: () => action("ai") },
        {
          id: "icon", label: t("图标底色"), icon: <RiContrastLine size={16} />,
          children: backgrounds.map(({ id, label }) => ({
            id, label,
            icon: current === id ? <RiCheckLine size={16} /> : <RiCircleLine size={14} />,
            onAction: () => { if (current !== id) update({ siteIconBackground: id }); },
          })),
        },
        ...(showSite ? [{ id: "site", label: t("查看同站收藏"), icon: <RiEarthLine size={16} />, onAction: showSite }] : []),
        { id: "archive", label: t("归档"), icon: <RiArchiveLine size={16} />, separatorBefore: true, onAction: () => action("archive") },
        { id: "delete", label: t("删除"), icon: <RiDeleteBinLine size={16} />, danger: true, onAction: () => action("delete") },
      ]}
    />
  );
}
