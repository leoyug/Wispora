import { FolderIcon, PlusIcon } from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { t } from "@/src/i18n/ui";

type CollectionEmptyStateProps =
  | { onCreate: () => void; onClear?: undefined; onSearch?: undefined }
  | { onCreate?: undefined; onClear: () => void; onSearch: () => void };

export function CollectionEmptyState({ onCreate, onClear, onSearch }: CollectionEmptyStateProps) {
  return <EmptyState
    title={t(onClear ? "没有找到匹配的灵感集" : "还没有灵感集")}
    description={t(onClear ? "换一个灵感集名称，或调整时间筛选。" : "把相关收藏放在一起。之后可以从侧栏的灵感集一次找回。")}
    icon={<FolderIcon size={32} />}
    actions={onClear ? <>
      <Button variant="primary" onPress={onClear}>{t("清除搜索与筛选")}</Button>
      <Button variant="secondary" onPress={onSearch}>{t("调整搜索与筛选")}</Button>
    </> : <Button variant="primary" raisedVariant="raisedPrimary" onPress={onCreate}><PlusIcon size={18} aria-hidden="true" />{t("新建灵感集")}</Button>}
  />;
}
