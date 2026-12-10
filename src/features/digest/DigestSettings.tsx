import { useEffect, useRef, useState } from "react";
import { SettingsCard, SettingsHeader, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { t } from "@/src/i18n/ui";
import { digestScheduleKey, writeDigestPreference, type DigestFrequency } from "./digestPreferences";

export function DigestSettings({ frequency }: { frequency?: DigestFrequency }) {
  const title = t("自动整理简报");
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

  return <>
    <SettingsHeader title={t("内容简报")} />
    <SettingsCard className="digest-settings">
      <SettingsRow title={title} description={t("自动汇总新收藏，并穿插值得重温的旧内容。")} control={frequency ? (
        <SegmentedControl label={title} value={pending ?? frequency} onChange={setFrequency} options={[
          { id: "off", label: t("关闭", "digest-frequency") },
          { id: "daily", label: t("每天") },
          { id: "weekly", label: t("每周") },
        ]} />
      ) : <span role="status">{t("正在读取…")}</span>}>
        {error ? <span className="is-error" role="alert">{t("简报设置保存失败，请重试。")}</span> : null}
      </SettingsRow>
    </SettingsCard>
  </>;
}
