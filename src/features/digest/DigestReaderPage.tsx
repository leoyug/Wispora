import { issueTitle, productName } from "./issueArchive";
import { ProductCover } from "./ProductCover";
import { issueLabel } from "@/src/i18n/digestIssue";
import { useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ListIcon, ArrowLeftIcon } from "@/src/components/ui/icons";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { digestRepository } from "@/src/db/digestRepository";
import { digestIssueNumbers, digestRangeLabel } from "@/src/domain/digest";
import { t } from "@/src/i18n/ui";
import { EditionReader } from "./EditionReader";
import { readingGroups, digestStats, localStory } from "./editionView";

export function DigestReaderPage({ id, onBack }: { id: string; onBack?: () => void }) {
  const data = useLiveQuery(async () => {
    const digest = await digestRepository.get(id);
    if (!digest) return null;
    const list = await digestRepository.summaries();
    const available = await digestRepository.availableSources([...digest.entries, ...digest.retrospective]);
    return { digest, list, available };
  }, [id]);
  useEffect(() => {
    if (data?.digest.id === id && !data.digest.readAt) void digestRepository.markRead(id).catch(() => undefined);
  }, [id, data?.digest.id]);
  if (!data || data.digest.id !== id)
    return (
      <main className="digest-reader">
        <a href="#digests" onClick={onBack ? e=>{e.preventDefault();onBack()} : undefined} className="button button-ghost">
          <ArrowLeftIcon size={18} />
          {t(onBack ? "返回图片预览" : "返回内容简报")}
        </a>
        {data === null ? (
          <EmptyState
            heading="h1"
            title={t("这份简报不存在")}
            description={t("返回内容简报，选择其他期数继续阅读。")}
            icon={<ListIcon size={32} />}
          />
        ) : (
          <p role="status">{t("正在读取简报…")}</p>
        )}
      </main>
    );
  const { digest, list, available } = data;
  const numbers = digestIssueNumbers(list);
  const index = list.findIndex((d) => d.id === id);
  const groups = readingGroups(digest, available);
  return (
    <ProductCover key={id} digest={digest} number={numbers.get(id)!}>
      {(cover, source) => (
        <EditionReader
          onBack={onBack}
          backLabel={onBack ? t("返回图片预览") : undefined}
          periodEnd={digest.periodEnd}
          cover={cover}
          coverSource={
            source && groups.some((group) => group.items.some((item) => item.id === source.id))
              ? {
                  id: source.id,
                  name: productName(source, digest.editorial?.picks?.find((p) => p.entryId === source.id)?.name),
                }
              : undefined
          }
          title={issueTitle(digest)}
          issue={issueLabel(digest.kind, numbers.get(id)!)}
          intro={digest.introduction}
          meta={digestRangeLabel(digest) + " · " + digestStats(digest)}
          closing={digest.editorial?.closing}
          groups={groups}
          related={digest.retrospective.map((e) => localStory(e, "brief", available))}
          daily={digest.kind === "daily"}
          positionKey={"digest.position." + id}
          offset={list.length - index}
          neighbors={onBack ? [] : [list[index + 1], list[index - 1]].map(
            (n) =>
              n && { issue: issueLabel(n.kind, numbers.get(n.id)!), title: issueTitle(n), href: "#digest/" + n.id },
          )}
        />
      )}
    </ProductCover>
  );
}
