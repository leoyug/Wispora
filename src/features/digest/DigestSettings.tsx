import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { SettingsCard, SettingsHeader, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { t } from "@/src/i18n/ui";
import { digestScheduleKey, writeDigestPreference, type DigestFrequency } from "./digestPreferences";

const SampleSettings = import.meta.env.DEV ? lazy(() => import("./sample/SampleSettings")) : null;

export function DigestSettings(props: { frequency?: DigestFrequency }) {
  if (SampleSettings && new URLSearchParams(location.search).has("digestDemo")) {
    return <Suspense fallback={null}><SampleSettings /></Suspense>;
  }
  return <LocalDigestSettings {...props} />;
}

function LocalDigestSettings({ frequency }: { frequency?: DigestFrequency }) {
  const title = t("简报生成频率");
  const [error, setError] = useState(false);
  const [pending, setPending] = useState<DigestFrequency>();
  const saveRevision = useRef(0);
  useEffect(() => {
    if (frequency === pending) setPending(undefined);
  }, [frequency, pending]);
  const setFrequency = (next: DigestFrequency) => {
    const revision = ++saveRevision.current;
    setPending(next);
    setError(false);
    void writeDigestPreference(digestScheduleKey, { frequency: next, since: Date.now() }).catch(() => {
      if (revision !== saveRevision.current) return;
      setPending(undefined);
      setError(true);
    });
  };

  return <div className="settings-form">
    <SettingsHeader title={t("内容简报")} description={t("简报会在本地汇总你的收藏。如需自动生成描述和标签，请先在「AI 助手」中连接 AI 服务并启用 AI 整理。")} />
    <SettingsCard className="digest-settings">
      <SettingsRow title={title} description={t("每天生成今日总结，或每周生成一周简报。周报还可能回顾过往收藏。")} control={frequency ? (
        <SegmentedControl label={title} value={pending ?? frequency} onChange={setFrequency} options={[
          { id: "off", label: t("关闭", "digest-frequency") },
          { id: "daily", label: t("每天") },
          { id: "weekly", label: t("每周") },
        ]} />
      ) : <span role="status">{t("正在读取…")}</span>}>
        {error ? <span className="is-error" role="alert">{t("简报设置保存失败，请重试。")}</span> : null}
      </SettingsRow>
    </SettingsCard>
  </div>;
}
