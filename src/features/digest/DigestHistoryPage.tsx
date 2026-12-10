import { useLayoutEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { RiFileList3Line, RiSearchLine } from "@remixicon/react";
import { Button } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { SearchTrigger } from "@/src/components/ui/SearchTrigger";
import { primaryModifier } from "@/src/lib/platform";
import { DigestEditionCard } from "@/src/components/inspiration/DigestEditionCard";
import { digestRepository } from "@/src/db/digestRepository";
import { digestRangeLabel } from "@/src/domain/digest";
import { t, tf } from "@/src/i18n/ui";

let savedHistory: { search: string; scroll: number; selected: string } | undefined;

export function DigestHistoryPage({ hasError, onRetry }: { hasError: boolean; onRetry: () => void }) {
  const [search, setSearch] = useState(savedHistory?.search ?? "");
  const digests = useLiveQuery(() => digestRepository.list(), []);
  const isLoaded = digests !== undefined;
  useLayoutEffect(() => {
    if (!isLoaded) return;
    window.scrollTo(0, savedHistory?.scroll ?? 0);
    if (savedHistory) document.getElementById(`edition-${savedHistory.selected}`)?.querySelector("a")?.focus({ preventScroll: true });
  }, [isLoaded]);

  const query = search.trim().toLocaleLowerCase();
  const filtered = digests?.filter((digest) => `${digest.title} ${digest.introduction} ${digestRangeLabel(digest)}`.toLocaleLowerCase().includes(query));

  return <div className="library-page digest-library-page">
    <header className="library-intro">
      <SearchTrigger aria-label={t("搜索往期简报")} query={search} onChange={setSearch} placeholder={t("搜索标题或日期…")} shortcut={[primaryModifier(), "K"]} />
    </header>
    <div className="collection-toolbar">
      <div className="digest-list-heading">
        <h1 className="breadcrumb-title">{t("内容简报")}</h1>
        {digests ? <span className="breadcrumb-count" role="status">{digests.length === 1 ? t("1 期") : tf("{count} 期", { count: digests.length })}</span> : null}
      </div>
    </div>
    {hasError ? <div role="alert" className="digest-error-row"><p>{t("简报生成失败，请重试。")}</p><Button onPress={onRetry}>{t("重试")}</Button></div> : null}
    {digests === undefined ? <div className="digest-loading" role="status">{t("正在读取简报…")}</div> : null}
    <div className="digest-edition-grid">{filtered?.map((digest) => <div key={digest.id} id={`edition-${digest.id}`}>
      <DigestEditionCard digest={digest} href={`#digest/${digest.id}`} onOpen={() => { savedHistory = { search, scroll: window.scrollY, selected: digest.id }; }} />
    </div>)}</div>
    {filtered?.length === 0 ? <EmptyState
      title={t(query ? "没有找到匹配的简报" : "还没有往期简报")}
      description={t(query ? "试试其他标题或日期。" : "开启自动整理后，有新收藏的日期或周次结束时会生成简报。")}
      icon={query ? <RiSearchLine size={24} /> : <RiFileList3Line size={24} />}
    /> : null}
  </div>;
}
