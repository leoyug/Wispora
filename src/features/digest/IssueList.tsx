import { createContext,useContext, Fragment, useLayoutEffect, useState, type ReactNode } from "react";
import { SidebarToggle,CompactSearch } from "@/src/components/layout/AppShell";
import { DigestEditionLayout } from "@/src/components/inspiration/DigestEditionCard";
import { NewspaperIcon, SearchIcon } from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { EmptyState } from "@/src/components/ui/EmptyState";
import { t, tf } from "@/src/i18n/ui";
import { DigestSearch } from "./DigestSearch";
import { canResume, filterIssues, issueName, type Issue } from "./issueArchive";
import "./issue-list.css";

export const DigestSearchSlot=createContext<ReactNode>(null);

type ListIssue = Issue & {
  cover: ReactNode;
  metadata: string;
  unread: boolean;
  positionKey: string;
  status?: ReactNode;
};

const histories = new Map<string, { search: string; scroll: number; selected: string }>();

export function IssueList({
  issues,
  disabled,
  error,
  scope = "library",
}: {
  issues?: ListIssue[];
  disabled?: boolean;
  error?: ReactNode;
  scope?: string;
}) {
  const sharedSearch=useContext(DigestSearchSlot);
  const [saved] = useState(() => histories.get(scope));
  const [search, setSearch] = useState(saved?.search ?? "");
  const loaded = !!issues;
  useLayoutEffect(() => {
    if (!loaded || !saved) return;
    document.querySelector(".main-content")?.scrollTo(0, saved.scroll);
    const link = document.getElementById("edition-" + saved.selected)?.querySelector("a");
    link?.focus({ preventScroll: true });
    const headerBottom =
      document.querySelector(".issue-library .workbench-header")?.getBoundingClientRect().bottom ?? 0;
    if (
      link &&
      (link.getBoundingClientRect().top >= innerHeight || link.getBoundingClientRect().bottom <= headerBottom)
    )
      link.scrollIntoView({ block: "center" });
  }, [loaded, saved]);

  const results = issues && filterIssues(issues, search);
  function updateSearch(value: string) {
    setSearch(value);
    histories.delete(scope);
    document.querySelector(".main-content")?.scrollTo(0, 0);
  }
  function remember(selected: string, query = search) {
    histories.set(scope, {
      search: query,
      selected,
      scroll: query === search ? (document.querySelector(".main-content")?.scrollTop ?? 0) : 0,
    });
  }
  return (
    <div className="library-page digest-library-page issue-library">
      <header className="workbench-header">
        <div className="digest-list-heading">
          <SidebarToggle />
          {results && (
            <span className="sr-only" role="status">
              {results.length === 1 ? t("1 期") : tf("{count} 期", { count: results.length })}
            </span>
          )}
        </div>
        <h1 className="issue-masthead" aria-label={`Wispora Digest · ${t("内容简报")}`}>
          <span className="paper-spark" aria-hidden="true" />
        </h1>
        <CompactSearch>{sharedSearch}</CompactSearch>
      </header>
      {!sharedSearch && <DigestSearch
        digests={issues}
        search={search}
        onSearch={updateSearch}
        onOpen={(id, query) => {
          remember(id, query);
          location.hash = "#digest/" + id;
        }}
      />}
      {error}
      {!loaded && (
        <div className="digest-loading" role="status">
          {t("正在读取简报…")}
        </div>
      )}
      {!!results?.length && (
        <div className="digest-edition-grid press-grid">
          {results.map((issue, index) => (
            <Fragment key={issue.id}>
              {!search && index === 1 && <h2>{t("往期简报")}</h2>}
              <div className={!search && index === 0 ? "latest" : undefined} id={"edition-" + issue.id}>
                <DigestEditionLayout
                  archiveLabel={issueName(issue.number)}
                  resume={!issue.unread && canResume(issue.positionKey)}
                  featured={!search && index === 0}
                  href={"#digest/" + issue.id}
                  onOpen={() => remember(issue.id)}
                  title={issue.title}
                  introduction={issue.introduction}
                  metadata={issue.metadata}
                  unread={issue.unread}
                  date={issue.date}
                  cover={issue.cover}
                />
                {issue.status}
              </div>
            </Fragment>
          ))}
        </div>
      )}
      {results?.length === 0 && (!error || search) && (
        <EmptyState
          title={t(search ? "没有找到匹配的简报" : "还没有简报")}
          description={
            search
              ? t("试试其他标题或日期。")
              : disabled
                ? t("自动出刊已关闭。选择每天或每周生成简报。")
                : t("先收藏感兴趣的内容。当天或本周结束后，有新收藏就会生成简报。")
          }
          actions={
            search ? (
              <Button onPress={() => updateSearch("")}>{t("清除搜索")}</Button>
            ) : (
              <Button
                onPress={() => {
                  location.hash = "settings/digest";
                }}
              >
                {t("简报设置")}
              </Button>
            )
          }
          icon={search ? <SearchIcon size={32} /> : <NewspaperIcon size={32} />}
        />
      )}
    </div>
  );
}
