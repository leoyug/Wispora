import { BookIcon, CircleCheckIcon, FolderIcon, SearchIcon, StarIcon } from "@/src/components/ui/icons";
import type { LibraryScope } from "@/src/domain/inspiration";
import type { ReactNode } from "react";
import { Button } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { t } from "@/src/i18n/ui";

export type LibraryEmptyStateKind = "library" | "scope" | "filtered" | "search-unavailable";

interface LibraryEmptyStateProps {
  kind: LibraryEmptyStateKind;
  scope: LibraryScope;
  collectionFilter?: boolean;
  isReadLaterView?: boolean;
  isCollection?: boolean;
  onAdd: () => void;
  onImport: () => void;
  onShowAll: () => void;
  onClear: () => void;
}

export function LibraryEmptyState({ kind, scope, collectionFilter, isReadLaterView = false, isCollection = false, onAdd, onImport, onShowAll, onClear }: LibraryEmptyStateProps) {
  let title: string;
  let description: string;
  let icon: ReactNode;
  let actions: ReactNode;

  if (kind === "library") {
    title = t("建立你的第一个收藏项");
    description = t("添加网站、文章或关注源，也可以导入已有的浏览器收藏。");
    icon = <FolderIcon size={32} />;
    actions = <><Button variant="primary" raisedVariant="raisedPrimary" onPress={onAdd}>{t("添加网站")}</Button><Button variant="secondary" raisedVariant="raisedSecondary" onPress={onImport}>{t("导入收藏")}</Button></>;
  } else if (kind === "scope") {
    title = isCollection ? t("这个灵感集还是空的") : isReadLaterView ? t("没有未读文章") : scope === "favorites" ? t("还没有星标收藏项") : scope === "unprocessed" ? t("没有待整理的收藏项") : t("当前范围还没有收藏项");
    description = isCollection ? t("用右上角的加号添加链接，或从收藏项菜单加入已有内容。") : isReadLaterView ? t("新添加的文章和标为未读的文章会显示在这里。") : scope === "favorites" ? t("为常用的收藏项添加星标，就能在这里快速找到。") : scope === "unprocessed" ? t("已有收藏项都补充了描述或标签，去看看其他内容吧。") : t("添加到这个范围的收藏项会显示在这里。");
    icon = isReadLaterView ? <BookIcon size={32} /> : scope === "favorites" ? <StarIcon size={32} /> : scope === "unprocessed" ? <CircleCheckIcon size={32} /> : <FolderIcon size={32} />;
    const isContentType = scope === "website" || scope === "article" || scope === "follow";
    actions = <>{isContentType && !isCollection ? <Button variant="primary" onPress={onAdd}>{t(scope === "article" ? "添加文章" : scope === "follow" ? "添加关注源" : "添加网站")}</Button> : null}<Button variant="secondary" onPress={onShowAll}>{t(isCollection ? "返回灵感集" : "查看全部收藏")}</Button></>;
  } else if (kind === "search-unavailable") {
    title = t("本地搜索暂时不可用");
    description = t("请重试，或返回工作台继续浏览。");
    icon = <SearchIcon size={32} />;
    actions = <Button variant="secondary" onPress={onClear}>{t("返回浏览")}</Button>;
  } else {
    title = t("没有符合筛选条件的收藏");
    description = collectionFilter && scope === "all" && !isCollection && !isReadLaterView ? t("试试其他灵感集，或清除筛选查看全部收藏。") : t("试试其他条件，或清除筛选。");
    icon = <SearchIcon size={32} />;
    actions = <Button variant="primary" onPress={onClear}>{t("清除筛选")}</Button>;
  }

  return <EmptyState title={title} description={description} icon={icon} actions={actions} />;
}
