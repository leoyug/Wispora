import {SidebarToggle} from "@/src/components/layout/AppShell"
import { retryDigest } from "@/src/ai/client";
import { Fragment, useLayoutEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { NewspaperIcon, SearchIcon } from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { DigestSearch, filterDigests } from "./DigestSearch";
import { DigestEditionLayout } from "@/src/components/inspiration/DigestEditionCard";
import { DigestCover } from "@/src/components/inspiration/DigestCover";
import { digestIssueNumbers, digestRangeLabel } from "@/src/domain/digest";
import { digestStats } from "./editionView";
import { digestRepository } from "@/src/db/digestRepository";
import { t, tf } from "@/src/i18n/ui";

let savedHistory: { search: string; scroll: number; selected: string } | undefined;

export function DigestHistoryPage({
  disabled,
  hasError,
  onRetry,
}: {
  disabled: boolean;
  hasError: boolean;
  onRetry: () => void;
}) {
  const [search, setSearch] = useState(savedHistory?.search ?? "");
  const jobs = useLiveQuery(
    async () => new Map((await digestRepository.jobs()).map((job) => [job.id, job.status])),
    [],
  );
  const [retryError, setRetryError] = useState("");
  const digests = useLiveQuery(() => digestRepository.list(), []);
  const isLoaded = digests !== undefined;
  useLayoutEffect(() => {
    if (!isLoaded) return;
    document.querySelector(".main-content")?.scrollTo(0, savedHistory?.scroll ?? 0);
    if (savedHistory)
      document.getElementById(`edition-${savedHistory.selected}`)?.querySelector("a")?.focus({ preventScroll: true });
  }, [isLoaded]);

  const query = search.trim().toLocaleLowerCase();
  const numbers = digestIssueNumbers(digests ?? []);
  const filtered = digests && filterDigests(digests, search);
  const rememberEdition = (id: string) => {
    savedHistory = { search, scroll: (document.querySelector(".main-content")?.scrollTop??0), selected: id };
  };

  return (
    <div className="library-page digest-library-page">
      <div className="workbench-header"><SidebarToggle/><header className="library-intro">
        <DigestSearch
          digests={digests}
          search={search}
          onSearch={setSearch}
          onOpen={(id) => {
            rememberEdition(id);
            window.location.hash = `#digest/${id}`;
          }}
        />
      </header>
      <div className="collection-toolbar">
        <div className="digest-list-heading toolbar-main-row">
          <h1 className="breadcrumb-title">{t("内容简报")}</h1>
          {filtered ? (
            <span className="breadcrumb-count" role="status">
              {filtered.length === 1 ? t("1 期") : tf("{count} 期", { count: filtered.length })}
            </span>
          ) : null}
        </div>
      </div>
      </div>
      {hasError ? (
        <div role="alert" className="digest-error-row">
          <p>{t("简报生成失败，请重试。")}</p>
          <Button onPress={onRetry}>{t("重试")}</Button>
        </div>
      ) : null}
      {digests === undefined ? (
        <div className="digest-loading" role="status">
          {t("正在读取简报…")}
        </div>
      ) : null}
      <div className="digest-edition-grid press-grid">
        {filtered?.map((digest, index) => {
          const status = jobs?.get(digest.id);
          const number = numbers.get(digest.id)!;
          const featured = !query && index === 0;
          return (
            <Fragment key={digest.id}>
              {!query && index === 1 && <h2>{t("往期简报")}</h2>}
              <div className={featured ? "latest" : undefined} id={"edition-" + digest.id}>
                <DigestEditionLayout
                  kind={digest.kind}
                  number={number}
                  featured={featured}
                  href={"#digest/" + digest.id}
                  onOpen={() => rememberEdition(digest.id)}
                  title={digest.title}
                  introduction={digest.introduction}
                  metadata={digestStats(digest)}
                  unread={!digest.readAt}
                  date={digestRangeLabel(digest)}
                  cover={<DigestCover digest={digest} number={number} large={featured} />}
                />
                {status && (
                  <div role="status" className="digest-error-row">
                    {status === "failed" ? (
                      <>
                        <span>
                          {retryError === digest.id
                            ? t("重试失败，请重新打开工作台。")
                            : t("AI 生成失败，已保留本地汇总。重试可能收费。")}
                        </span>
                        <Button
                          onPress={() => {
                            setRetryError("");
                            void retryDigest(digest.id).catch(() => setRetryError(digest.id));
                          }}
                        >
                          {t("重试")}
                        </Button>
                      </>
                    ) : (
                      t("正在生成 AI 简报，可先阅读本地汇总。")
                    )}
                  </div>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
      {!hasError && filtered?.length === 0 ? (
        <EmptyState
          title={t(query ? "没有找到匹配的简报" : "还没有往期简报")}
          description={
            query
              ? t("试试其他标题或日期。")
              : disabled
                ? t("自动出刊已关闭。选择每天或每周生成简报。")
                : t("先收藏感兴趣的内容。当天或本周结束后，有新收藏就会生成简报。")
          }
          actions={
            query ? (
              <Button onPress={() => setSearch("")}>{t("清除搜索")}</Button>
            ) : (
              <Button
                onPress={() => {
                  window.location.hash = "settings/digest";
                }}
              >
                {t("简报设置")}
              </Button>
            )
          }
          icon={query ? <SearchIcon size={32} /> : <NewspaperIcon size={32} />}
        />
      ) : null}
    </div>
  );
}
