import { InlineHelp } from "@/src/components/ui/InlineHelp";
import { useEffect, useRef, useState } from "react";

import { subscribeTaskUpdates } from "@/src/ai/taskUpdates";
import { defaultPreferences, permits, validatePreferences, type Preferences } from "@/src/ai/preferences";
import type { AiSettings, PageAnalysis } from "@/src/ai/types";
import { SettingsCard, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { FacetFilter } from "@/src/components/ui/FacetFilter";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Switch } from "@/src/components/ui/Switch";
import { Field } from "@/src/components/ui/Field";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { inspirationRepository } from "@/src/db/repository";
import { t, tf } from "@/src/i18n/ui";

export function AiPreferences({ settings, change, preview }: {
  settings: AiSettings;
  change: (preferences: Preferences) => void;
  preview: () => Promise<PageAnalysis>;
}) {
  const p = settings.preferences ?? defaultPreferences;
  const patch = (values: Partial<Preferences>) => change({ ...p, ...values });
  const [result, setResult] = useState<PageAnalysis>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const revision = useRef(0);
  useEffect(() => { revision.current++; setResult(undefined); setError(""); }, [settings]);
  async function run() {
    const id = revision.current;
    setBusy(true); setError(""); setResult(undefined);
    try {
      validatePreferences(p);
      const response = await preview();
      if (revision.current === id) setResult(response);
    } catch (reason) {
      if (revision.current === id) setError(reason instanceof Error ? t(reason.message) : t("预览失败，请重试。"));
    } finally { setBusy(false); }
  }
  return <>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("整理偏好", "settingsSection")} />
      <SettingsCard className="ai-settings-card">
        <Switch label={t("自动生成描述")} description={t("根据收藏内容概括主题和用途，保留手动编辑的描述。")} isSelected={p.description} onChange={(description) => patch({ description })} />
        {p.description && <SettingsRow title={t("描述长度")} description={t("选择生成的描述要包含多少细节。")} control={
          <SegmentedControl<Preferences["length"]> label={t("描述长度")} value={p.length} onChange={(length) => patch({ length })}
            options={[{ id: "short", label: t("简短") }, { id: "medium", label: t("适中") }, { id: "long", label: t("详细") }]} />
        } />}
        <Switch label={t("自动生成标签")} description={t("只生成有内容依据的标签，没有合适的标签时留空。")} isSelected={p.tags} onChange={(tags) => patch({ tags })} />
        {p.tags && <Switch label={t("优先使用已有标签")} description={t("发送最多 100 个已有标签名称，减少近义标签。")} isSelected={p.reuse} onChange={(reuse) => patch({ reuse })} />}
        <SettingsRow title={t("生成语言")} description={t("选择 AI 生成描述和标签时使用的语言。")} control={
          <SelectMenu<Preferences["language"]> label={t("生成语言")} value={p.language} onChange={(language) => patch({ language })}
            options={[{ value: "auto", label: t("跟随界面") }, { value: "zh-CN", label: t("简体中文") }, { value: "en-US", label: "English" }, { value: "original", label: t("原文语言") }]} />
        } />
        <SettingsRow title={t("自定义整理要求")} description={t("仅影响生成内容。请勿填写密钥或私人信息。")}>
          <Field multiline hideLabel rows={3} maxLength={1000} label={t("自定义整理要求")} value={p.instructions}
            placeholder={t("例如，重点描述视觉风格、交互特点和设计参考价值。")} onChange={(instructions) => patch({ instructions })} />
        </SettingsRow>
      </SettingsCard>
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("发送范围")} />
      <SettingsCard>
        <SettingsRow title={t("整理范围")} description={<>
          {t("可多选，至少保留一种内容类型。")}{" "}
          <InlineHelp label={t("适用于哪些任务？")}>{t("自动整理、手动整理和重试都只处理选中的内容类型。")}</InlineHelp>
        </>} control={
          <FacetFilter presentation="select" label={t("整理范围")} disallowEmptySelection
            options={[{ id: "website", label: t("网站") }, { id: "article", label: t("文章") }, { id: "follow", label: t("关注源") }]}
            selectedValues={p.kinds} onChange={(values) => patch({ kinds: values as Preferences["kinds"] })} />
        } />
        <Switch label={t("发送网页正文")} isSelected={p.body} onChange={(body) => patch({ body })}
          description={t("关闭后，AI 仍会收到链接、类型、标题和当前描述，但不会收到网页正文或摘录。")} />
        <SettingsRow title={t("排除网站")} description={t("每行填写一个域名。保存后，这些网站及其子域名的收藏不会发送给 AI 整理。")}>
          <Field multiline hideLabel rows={3} maxLength={4000} label={t("排除网站")} value={p.excluded} placeholder="example.com" onChange={(excluded) => patch({ excluded })} />
        </SettingsRow>
      </SettingsCard>
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("整理效果预览", "settingsSection")} />
      <SettingsCard className="ai-settings-card">
        <SettingsRow title="Studio Kit · example.com" description={t("使用当前表单和内置组件库示例发起真实请求，可能产生费用。不会发送私人收藏或保存结果。")}
          control={<Button variant="muted" size="sm" isDisabled={busy} onPress={() => void run()}>{busy ? t("生成中…") : result ? t("重新生成") : t("预览效果")}</Button>}>
          <div role="status">{result && <div className="ai-preview-result"><p>{result.description || (p.description ? t("未生成描述") : "")}</p>
            <div className="ai-preview-tags">{result.tags.map((tag) => <Badge key={tag}>{tag}</Badge>)}</div></div>}</div>
          {error && <p role="alert" className="is-error">{error}</p>}
        </SettingsRow>
      </SettingsCard>
    </section>
  </>;
}

const statuses = { pending: "待处理", running: "处理中", complete: "已完成", failed: "失败", excluded: "已排除" };
export function AiTasks({ saved, retry }: { saved: AiSettings; retry: (id?: string) => Promise<void> }) {
  const [revision, refresh] = useState(0);
  useEffect(() => subscribeTaskUpdates(() => refresh((n) => n + 1)), []);
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tasks, setTasks] = useState<Awaited<ReturnType<typeof inspirationRepository.listAiTaskDetails>>>();
  useEffect(() => {
    let active = true;
    void inspirationRepository.listAiTaskDetails().then((rows) => {
      if (active) { setTasks(rows); setFailed(false); }
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [saved, open, revision]);
  const [limit, setLimit] = useState(10);
  const [busy, setBusy] = useState(false);
  const rows = (tasks ?? []).map((task) => ({
    ...task, state: task.status !== "complete" && task.status !== "running" && !permits(saved.preferences ?? defaultPreferences, task) ? "excluded" as const : task.status,
  }));
  const visible = rows.filter((row) => filter === "all" || row.state === filter);
  const summary = Object.entries(statuses).map(([state, label]) => t(label) + " " + rows.filter((row) => row.state === state).length).join(" · ");
  const run = async (id?: string) => {
    setBusy(true);
    try { await retry(id); } finally { setBusy(false); refresh((n) => n + 1); }
  };
  return <SettingsCard className="ai-settings-card">
    <SettingsRow title={t("整理进度")} description={failed ? t("无法读取任务，请重新打开任务详情。") : tasks ? summary : t("正在读取…")}
      control={<Button variant="muted" size="sm" isDisabled={!saved.enabled || busy || !rows.some((row) => row.state === "failed")} onPress={() => void run()}>{t("重试失败任务")}</Button>} />
    <SettingsRow title={t("任务详情")} description={t("按最近更新时间排列，使用已保存的设置重试。")}
      control={<Button variant="muted" size="sm" onPress={() => setOpen(!open)} aria-expanded={open}>{open ? t("收起") : t("查看任务")}</Button>} />
    {open && <>
      <SettingsRow title={t("任务状态")} control={<SelectMenu label={t("任务状态")} value={filter} onChange={(value) => { setFilter(value); setLimit(10); }}
        options={Object.entries({ all: "全部", ...statuses }).map(([value, label]) => ({ value, label: t(label) }))} />} />
      {visible.slice(0, limit).map((row) => <SettingsRow key={row.id} title={row.title || row.url}
        description={tf("{status} · 尝试 {count} 次 · {date}", { status: t(statuses[row.state]), count: row.attempts, date: new Date(row.updatedAt).toLocaleString() })}
        control={row.state === "failed" && <Button variant="muted" size="sm" isDisabled={busy || !saved.enabled} onPress={() => void run(row.itemId)}>{t("重试")}</Button>}>
        {row.state === "failed" && row.lastError && <span className="is-error">{t(row.lastError)}</span>}
      </SettingsRow>)}
      {!visible.length && <div className="settings-empty-row">{t("没有符合条件的任务。")}</div>}
      {visible.length > limit && <div className="settings-empty-row"><Button size="sm" variant="muted" onPress={() => setLimit(limit + 10)}>{t("显示更多")}</Button></div>}
    </>}
  </SettingsCard>;
}
