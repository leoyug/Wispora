import type { ReactNode } from "react";
import { digestRangeLabel, type ContentDigest } from "@/src/domain/digest";
import { Card } from "@/src/components/ui/Card";
import { t, tf } from "@/src/i18n/ui";
import { DigestCover } from "./DigestCover";

type CardLink = { href: string; onOpen?: () => void };

export function DigestEditionCard({ digest, ...link }: CardLink & { digest: ContentDigest }) {
  return (
    <DigestEditionLayout
      {...link}
      title={digest.title}
      date={digestRangeLabel(digest)}
      unread={!digest.readAt}
      cover={<DigestCover digest={digest} />}
      introduction={digest.introduction}
      metadata={
        <>
          Leo · {tf("{count} 条收藏", { count: digest.entries.length })}
          {digest.retrospective.length ? ` · ${tf("{count} 条回顾", { count: digest.retrospective.length })}` : ""}
        </>
      }
    />
  );
}

type LayoutProps = CardLink & {
  title: string;
  date: string;
  unread: boolean;
  cover: ReactNode;
  introduction: string;
  metadata: ReactNode;
};

export function DigestEditionLayout({ title, date, unread, cover, introduction, metadata, href, onOpen }: LayoutProps) {
  return (
    <Card interactive className="digest-edition-card">
      <a href={href} onClick={onOpen} aria-label={`${title} · ${date}${unread ? ` · ${t("未读")}` : ""}`}>
        {cover}
        <div className="digest-edition-copy">
          <div className="digest-edition-date">
            <span>{date}</span>
            {unread && <span className="digest-unread-dot" aria-hidden="true" />}
          </div>
          <h2>{title}</h2>
          <p>{introduction}</p>
          <span className="digest-edition-meta">{metadata}</span>
        </div>
      </a>
    </Card>
  );
}
