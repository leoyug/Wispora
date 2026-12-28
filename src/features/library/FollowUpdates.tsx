import { useEffect, useRef, useState } from "react";
import { fetchFollowUpdates, type FollowUpdate } from "@/src/capture/followUpdates";
import { RefreshIcon } from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { onOriginalLink } from "@/src/lib/generalPreferences";
import { t } from "@/src/i18n/ui";

export function FollowUpdates({ url }: { url: string }) {
  const request = useRef<AbortController | null>(null);
  const [entries, setEntries] = useState<FollowUpdate[]>([]);
  const [status, setStatus] = useState("授权后读取本站公开内容，完成后释放临时权限。");
  const [busy, setBusy] = useState(false);
  useEffect(() => () => request.current?.abort(), []);

  async function refresh() {
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setStatus("正在获取动态…");
    try {
      const result = await fetchFollowUpdates(url, controller.signal);
      if (!result) setStatus("未获得本站访问权限。");
      else {
        setEntries(result);
        setStatus(result.length ? "" : "未找到公开动态，可访问主页查看。");
      }
    } catch {
      setStatus("无法获取动态，请稍后重试。");
    } finally {
      setBusy(false);
    }
  }

  return <section className="wd-updates" aria-busy={busy}>
    <header>
      <h3>{t("最新动态")}</h3>
      <Button variant="ghost" size="sm" isDisabled={busy} onPress={() => void refresh()}>
        <RefreshIcon size={16} aria-hidden="true" focusable="false" />
        {entries.length ? t("刷新动态") : t("获取动态")}
      </Button>
    </header>
    <div role="status">{status && t(status)}</div>
    {entries.length > 0 && <ul>{entries.map(entry => <li key={entry.url}>
      <a href={entry.url} target="_blank" rel="noreferrer" onClick={onOriginalLink}>
        <span>{entry.title}</span>
        {entry.date && <time dateTime={entry.date}>{entry.date}</time>}
      </a>
    </li>)}</ul>}
  </section>;
}
