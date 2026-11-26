import { isUnreadArticle, type LibraryItem } from "@/src/domain/inspiration";
import { t } from "@/src/i18n/ui";
import { SiteIcon } from "./SiteIcon";

export function InspirationSourceIcon({ item }: { item: LibraryItem }) {
  return (
    <span className="inspiration-source-icon">
      {isUnreadArticle(item) && <span className="article-unread-indicator" role="img" aria-label={t("未读")} />}
      <SiteIcon item={item} />
    </span>
  );
}
