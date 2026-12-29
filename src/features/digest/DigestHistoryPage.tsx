import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { retryDigest } from "@/src/ai/client";
import { Button } from "@/src/components/ui/Button";
import { digestRepository } from "@/src/db/digestRepository";
import { t } from "@/src/i18n/ui";
import { digestStats } from "./editionView";
import { ProductCover } from "./ProductCover";
import { archiveIssues } from "./issueArchive";
import { IssueList } from "./IssueList";

function RetryIssue({ id }: { id: string }) {
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  return (
    <div role="status" className="digest-error-row">
      <span>
        {state === "failed" ? t("重试失败，请重新打开工作台。") : t("AI 生成失败，已保留本地汇总。重试可能收费。")}
      </span>
      <Button
        size="sm"
        isDisabled={state === "pending"}
        onPress={async () => {
          if (state === "pending") return;
          setState("pending");
          try {
            await retryDigest(id);
            setState("idle");
          } catch {
            setState("failed");
          }
        }}
      >
        {t("重试")}
      </Button>
    </div>
  );
}

export function DigestHistoryPage({
  disabled,
  hasError,
  onRetry,
}: {
  disabled: boolean;
  hasError: boolean;
  onRetry: () => void;
}) {
  const jobs = useLiveQuery(
    async () => new Map((await digestRepository.jobs()).map((job) => [job.id, job.status])),
    [],
  );
  const digests = useLiveQuery(() => digestRepository.summaries(), []);
  const issues =
    digests &&
    archiveIssues(digests).map(({ digest, ...issue }) => {
      const status = jobs?.get(issue.id);
      return {
        ...issue,
        metadata: digestStats(digest),
        unread: !digest.readAt,
        positionKey: "digest.position." + issue.id,
        cover: <ProductCover digest={digest} number={issue.number} />,
        status:
          status === "failed" ? (
            <RetryIssue id={issue.id} />
          ) : (
            status && (
              <div role="status" className="digest-error-row">
                {t("正在生成 AI 简报，可先阅读本地汇总。")}
              </div>
            )
          ),
      };
    });
  return (
    <IssueList
      issues={issues}
      disabled={disabled}
      error={
        hasError && (
          <div role="alert" className="digest-error-row">
            <span>{t("简报生成失败，请重试。")}</span>
            <Button size="sm" onPress={onRetry}>
              {t("重试")}
            </Button>
          </div>
        )
      }
    />
  );
}
