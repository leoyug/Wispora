import {
  ArchiveIcon,
  SunIcon,
  MoonIcon,
  ContrastIcon,
  CopyIcon,
  FileIcon,
  GlobeIcon,
  MoreIcon,
  TrashIcon,
} from "@/src/components/ui/icons";
import { AnchoredContextMenu } from "@/src/components/ui/ContextMenu";
import { Button } from "@/src/components/ui/Button";
import { t } from "@/src/i18n/ui";
import type { LibraryItem, UpdateSavedItemInput } from "@/src/domain/inspiration";
export function DetailMore({
  item,
  translationOptions,
  hasSnapshot,
  action,
  update,
  showSite,
}: {
  item: LibraryItem;
  translationOptions?: () => void;
  hasSnapshot: boolean;
  action: (key: string) => void;
  update: (input: UpdateSavedItemInput) => void;
  showSite?: () => void;
}) {
  const current = item.siteIconBackgroundOverride ?? "auto";
  const backgrounds = [
    { id: "auto", label: t("自动"), Icon: ContrastIcon },
    { id: "light", label: t("浅底"), Icon: SunIcon },
    { id: "dark", label: t("深底"), Icon: MoonIcon },
  ] as const;
  return (
    <AnchoredContextMenu
      label={t("更多")}
      trigger={<Button variant="ghost" size="icon" aria-label={t("更多")}><MoreIcon size={20} /></Button>}
      actions={[
        { id: "copy", label: t("复制链接"), icon: <CopyIcon size={18} />, onAction: () => action("copy") },
        ...(translationOptions ? [{id:"translation",label:t("翻译选项"),icon:<FileIcon size={18} />,onAction:translationOptions}] : []),
        ...(hasSnapshot ? [{ id: "snapshot", label: t("查看快照"), icon: <FileIcon size={18} />, onAction: () => action("snapshot") }] : []),
        {
          id: "icon", label: t("图标底色"), icon: <ContrastIcon size={18} />,
          selectedId: current,
          children: backgrounds.map(({ id, label, Icon }) => ({
            id, label,
            icon: <Icon size={18} />,
            onAction: () => { if (current !== id) update({ siteIconBackground: id }); },
          })),
        },
        ...(showSite ? [{ id: "site", label: t("查看同站收藏"), icon: <GlobeIcon size={18} />, onAction: showSite }] : []),
        { id: "archive", label: t("归档"), icon: <ArchiveIcon size={18} />, separatorBefore: true, onAction: () => action("archive") },
        { id: "delete", label: t("删除"), icon: <TrashIcon size={18} />, danger: true, onAction: () => action("delete") },
      ]}
    />
  );
}
