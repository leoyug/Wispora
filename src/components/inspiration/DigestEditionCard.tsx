import { issueLabel } from "@/src/i18n/digestIssue";
import { ArrowRight } from "kubai-icons-react/line";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { digestRangeLabel, type ContentDigest } from "@/src/domain/digest";
import { Badge } from "@/src/components/ui/Badge";
import { buttonStyles } from "@/src/components/ui/Button";
import { Card } from "@/src/components/ui/Card";
import { t, tf } from "@/src/i18n/ui";
import { DigestCover } from "./DigestCover";

type CardLink = { featured?: boolean; href: string; onOpen?: () => void };

export function DigestEditionCard({ digest, number, ...link }: CardLink & { digest: ContentDigest; number?: number }) {
  return (
    <DigestEditionLayout
      {...link}
      kind={digest.kind}
      number={number}
      title={digest.title}
      date={digestRangeLabel(digest)}
      unread={!digest.readAt}
      cover={<DigestCover digest={digest} number={number} large={link.featured} />}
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

type LayoutProps = (
  | (CardLink & { previewAction?: never })
  | {
      featured: true;
      previewAction: ReactNode;
      href?: never;
      onOpen?: never;
    }
) & {
  title: string;
  date: string;
  kind: ContentDigest["kind"];
  number?: number;
  unread: boolean;
  cover: ReactNode;
  introduction: string;
  metadata: ReactNode;
};

export function DigestEditionLayout({
  title,
  date,
  kind,
  number,
  unread,
  cover,
  introduction,
  metadata,
  href,
  onOpen,
  featured,
  previewAction,
}: LayoutProps) {
  const issue = number ? issueLabel(kind, number) : undefined;
  const action = unread ? t("开始阅读") : t("再次阅读");
  const [punch, setPunch] = useState<"press" | "release">();
  const pending = useRef<number[]>([]);
  useEffect(() => {
    function cancel() {
      pending.current.forEach(clearTimeout);
      pending.current = [];
      setPunch(undefined);
    }
    if (!featured || !unread) return;
    window.addEventListener("hashchange", cancel);
    return () => {
      window.removeEventListener("hashchange", cancel);
      pending.current.forEach(clearTimeout);
      pending.current = [];
    };
  }, [href, featured, unread]);

  function open(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey ||
      event.shiftKey
    )
      return;
    if (
      !featured ||
      !unread ||
      !href?.startsWith("#digest/") ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      onOpen?.();
      return;
    }
    event.preventDefault();
    if (pending.current.length) return;
    const link = event.currentTarget;
    setPunch("press");
    pending.current = [
      window.setTimeout(() => setPunch("release"), 180),
      window.setTimeout(() => {
        if (!link.isConnected || link.getAttribute("href") !== href) return;
        onOpen?.();
        location.hash = href;
      }, 780),
    ];
  }

  const punched = !unread || punch === "release";
  const dateRow = (
    <div className="digest-edition-date">
      {featured && (
        <span className="press-kicker">
          <Badge>{previewAction ? t("简报样张") : t("最新一期")}</Badge>
        </span>
      )}
      {featured ? (
        <span className="ticket-wrap">
          <span className="press-ticket" data-punch={punch} data-read={punched || undefined}>
            {date}
            {issue && <span className="press-ticket-number">{issue}</span>}
            {!punched && <span className="digest-unread-dot" aria-hidden="true" />}
          </span>
          {punch === "release" && <span className="ticket-cutout" aria-hidden="true" />}
        </span>
      ) : (
        <>
          <span>{date}</span>
          {issue && <span className="archive-issue">{issue}</span>}
          {unread && <span className="digest-unread-dot" aria-hidden="true" />}
        </>
      )}
    </div>
  );
  const content = (
    <>
      {featured && dateRow}
      <div className={featured ? "press-cover" : "archive-cover"}>{cover}</div>
      <div className="digest-edition-copy">
        {!featured && dateRow}
        <h2>{title}</h2>
        <p>{introduction}</p>
        {featured ? (
          <div className="press-byline">
            <span className="digest-edition-meta">{metadata}</span>
            {previewAction ?? (
              <span className={buttonStyles({ variant: "contrast", className: "press-read" })}>
                {action}
                <ArrowRight size={18} aria-hidden="true" />
              </span>
            )}
          </div>
        ) : (
          <div className="archive-footer">
            <span className="digest-edition-meta">{metadata}</span>
            <ArrowRight size={17} aria-hidden="true" />
          </div>
        )}
      </div>
    </>
  );
  return (
    <Card interactive={!previewAction} className={featured ? "press-frame lead" : "digest-edition-card"}>
      {previewAction ? (
        <div className="press-card press-hero">{content}</div>
      ) : (
        <a
          className={featured ? "press-card press-hero" : undefined}
          href={href}
          onClick={open}
          aria-label={[featured && t("最新一期"), title, date, issue, unread && t("未读"), featured && action]
            .filter(Boolean)
            .join(" · ")}
        >
          {content}
        </a>
      )}
    </Card>
  );
}
