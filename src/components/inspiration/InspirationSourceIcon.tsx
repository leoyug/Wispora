import { GlobeIcon, ExternalLinkIcon, FileIcon, UserCheckIcon } from "@/src/components/ui/icons";
import { onOriginalLink } from "@/src/lib/generalPreferences";
import { sourceDomain } from "@/src/lib/sourceDomain";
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

export const contentKindIcons = {
  website: [GlobeIcon, "网站"],
  article: [FileIcon, "文章"],
  follow: [UserCheckIcon, "关注源"],
} as const;

export function InspirationSourceLink({ item, compact = false, inactive = false }: { item: LibraryItem; compact?: boolean; inactive?: boolean }) {
  const [Icon, label] = contentKindIcons[item.kind];
  return (
    <span inert={inactive} className={compact ? "source-identity compact-list-url" : "source-identity"}>
      <a className="card-url-link" href={item.url} onClick={onOriginalLink} target="_blank" rel="noreferrer" title={item.url}>
        <span className="source-link-slot">
          {!compact && <InspirationSourceIcon item={item} />}
          <ExternalLinkIcon className="source-jump" size={16} aria-hidden="true" />
        </span>
        <span className="card-url-text">{sourceDomain(item.url, item.sourceLabel)}</span>
      </a>
      <span aria-hidden="true">·</span>
      <span className="source-kind" role="img" aria-label={t(label)} title={t(label)}><Icon size={16} aria-hidden="true" /></span>
    </span>
  );
}
