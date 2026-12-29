import { formatUiDate } from "@/src/i18n/date";
import { InlineHelp } from "@/src/components/ui/InlineHelp";
import { useEffect, useState } from "react";

import { subscribeTaskUpdates } from "@/src/ai/taskUpdates";
import { defaultPreferences, permits, type Preferences } from "@/src/ai/preferences";
import type { AiSettings } from "@/src/ai/types";
import {
  SettingsLoadMore,
  SettingsListHeader,
  SettingsDisclosure,
  SettingsCard,
  SettingsGroup,
  SettingsRow,
  SettingsSectionHeading,
} from "@/src/components/settings/SettingsPrimitives";
import { FacetFilter } from "@/src/components/ui/FacetFilter";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Switch } from "@/src/components/ui/Switch";
import { Field } from "@/src/components/ui/Field";

import { Button } from "@/src/components/ui/Button";
import { inspirationRepository } from "@/src/db/repository";
import { t, tf } from "@/src/i18n/ui";

import { InspirationCard } from "@/src/components/inspiration/InspirationCard";
import { ModalOverlay, Modal, Dialog, FormDialogHeader } from "@/src/components/ui/Modal";
import { settingsExamples } from "./settingsExamples";

export function OrganizationExample({ settings, close }: { settings: AiSettings; close: () => void }) {
  const p = settings.preferences ?? defaultPreferences;
  const example = settingsExamples().find((item) => p.kinds.includes(item.kind));
  if (!example) return null;
  const text = example.description;
  const description =
    p.length === "short"
      ? text.split(/[，,]/)[0]!
      : p.length === "long"
        ? text + " " + t("适合在开始新项目时寻找灵感。")
        : text;
  const item = {
    ...example,
    description: p.description ? description : "",
    tags: p.tags ? [...example.tags, t("设计参考")] : [],
  };
  return (
    <ModalOverlay className="detail-overlay settings-example-overlay" isOpen isDismissable onOpenChange={(v) => !v && close()}>
      <Modal className="form-modal">
        <Dialog className="form-dialog">
          <FormDialogHeader
            icon="tags"
            title={t("整理示例")}
            description={t("使用内置样例，不读取收藏，也不调用 AI。")}
            closeLabel={t("关闭")}
            onClose={close}
          />
          <div className="form-dialog-body">
            <div className="settings-example-card" inert>
              <InspirationCard item={item} onOpen={() => {}} onTagClick={() => {}} />
            </div>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
export function AiPreferences({ settings, change }: { settings: AiSettings; change: (p: Preferences) => void }) {
  const p = settings.preferences ?? defaultPreferences;
  const patch = (values: Partial<Preferences>) => change({ ...p, ...values });
  return (
    <div className="settings-sections">
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("整理范围")} />
        <SettingsCard>
          <SettingsRow
            title={t("内容类型")}
            description={
              <>
                {t("可多选，至少保留一种内容类型。")}{" "}
                <InlineHelp label={t("适用于哪些任务？")}>
                  {t("自动整理、手动整理和重试都只处理选中的内容类型。")}
                </InlineHelp>
              </>
            }
            control={
              <FacetFilter
                presentation="select"
                label={t("内容类型")}
                disallowEmptySelection
                options={[
                  { id: "website", label: t("网站") },
                  { id: "article", label: t("文章") },
                  { id: "follow", label: t("关注源") },
                ]}
                selectedValues={p.kinds}
                onChange={(values) => patch({ kinds: values as Preferences["kinds"] })}
              />
            }
          />
          <SettingsDisclosure
            title={t("排除网站")}
            description={t("这些网站及其子域名的收藏不会发送给 AI。")}
            action={t("编辑")}
          >
            <SettingsRow title={t("每行填写一个域名")}>
              <Field
                multiline
                hideLabel
                rows={3}
                maxLength={4000}
                label={t("排除网站")}
                value={p.excluded}
                placeholder="example.com"
                onChange={(excluded) => patch({ excluded })}
              />
            </SettingsRow>
          </SettingsDisclosure>
          <Switch
            label={t("发送网页正文")}
            isSelected={p.body}
            onChange={(body) => patch({ body })}
            description={t("关闭后，AI 仍会收到链接、类型、标题和当前描述，但不会收到网页正文或摘录。")}
          />
        </SettingsCard>
      </section>
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("生成偏好")} />
        <SettingsCard className="ai-settings-card">
          <SettingsRow
            title={t("生成语言")}
            description={t("选择 AI 生成描述和标签时使用的语言。")}
            control={
              <SelectMenu<Preferences["language"]>
                label={t("生成语言")}
                value={p.language}
                onChange={(language) => patch({ language })}
                options={[
                  { value: "auto", label: t("跟随界面") },
                  { value: "zh-CN", label: t("简体中文") },
                  { value: "en-US", label: "English" },
                  { value: "original", label: t("原文语言") },
                ]}
              />
            }
          />
          <SettingsGroup
            label={t("自动生成描述")}
            parent={
              <Switch
                label={t("自动生成描述")}
                description={t("根据收藏内容概括主题和用途，保留手动编辑的描述。")}
                isSelected={p.description}
                onChange={(description) => patch({ description })}
              />
            }
          >
            {p.description && (
              <SettingsRow
                title={t("描述长度")}
                control={
                  <SegmentedControl<Preferences["length"]>
                    label={t("描述长度")}
                    value={p.length}
                    onChange={(length) => patch({ length })}
                    options={[
                      { id: "short", label: t("简短") },
                      { id: "medium", label: t("适中") },
                      { id: "long", label: t("详细") },
                    ]}
                  />
                }
              />
            )}
          </SettingsGroup>
          <SettingsGroup
            label={t("自动生成标签")}
            parent={
              <Switch
                label={t("自动生成标签")}
                description={t("只生成有内容依据的标签，没有合适的标签时留空。")}
                isSelected={p.tags}
                onChange={(tags) => patch({ tags })}
              />
            }
          >
            {p.tags && (
              <Switch
                label={t("优先使用已有标签")}
                description={t("发送最多 100 个已有标签名称，减少近义标签。")}
                isSelected={p.reuse}
                onChange={(reuse) => patch({ reuse })}
              />
            )}
          </SettingsGroup>
          <SettingsDisclosure
            title={t("自定义整理要求")}
            description={t("仅影响生成内容。请勿填写密钥或私人信息。")}
            action={t("编辑")}
          >
            <SettingsRow title={t("整理要求")}>
              <Field
                multiline
                hideLabel
                rows={3}
                maxLength={1000}
                label={t("自定义整理要求")}
                value={p.instructions}
                placeholder={t("例如，重点描述视觉风格、交互特点和设计参考价值。")}
                onChange={(instructions) => patch({ instructions })}
              />
            </SettingsRow>
          </SettingsDisclosure>
        </SettingsCard>
      </section>
    </div>
  );
}
const statuses = { pending: "待处理", running: "处理中", complete: "已完成", failed: "失败", excluded: "已排除" };
export function AiTasks({ saved, retry }: { saved: AiSettings; retry: (id?: string) => Promise<void> }) {
  const [revision, refresh] = useState(0);
  useEffect(() => subscribeTaskUpdates(() => refresh((n) => n + 1)), []);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [failed, setFailed] = useState(false);
  const [tasks, setTasks] = useState<Awaited<ReturnType<typeof inspirationRepository.listAiTaskDetails>>>();
  useEffect(() => {
    let active = true;
    void inspirationRepository
      .listAiTaskDetails()
      .then((rows) => {
        if (active) {
          setTasks(rows);
          setFailed(false);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [saved, revision]);
  const [limit, setLimit] = useState(10);
  const [busy, setBusy] = useState(false);
  const rows = (tasks ?? []).map((task) => ({
    ...task,
    state:
      task.status !== "complete" && task.status !== "running" && !permits(saved.preferences ?? defaultPreferences, task)
        ? ("excluded" as const)
        : task.status,
  }));

  const matches = rows.filter((row) => (row.title + " " + row.url).toLowerCase().includes(query.trim().toLowerCase()));
  const visible = matches.filter((row) => filter === "all" || filter === row.state);
  const run = async (id?: string) => {
    setBusy(true);
    try {
      await retry(id);
    } finally {
      setBusy(false);
      refresh((n) => n + 1);
    }
  };

  return (
    <section className="settings-form-section">
      <SettingsListHeader
        title={t("整理记录")}
        description={t("查看每条收藏的整理结果，失败后可用已保存的设置重试。")}
        placeholder={t("搜索收藏")}
        query={query}
        onSearch={(v) => {
          setQuery(v);
          setLimit(10);
        }}
      >
        <SelectMenu
          label={t("按状态筛选")}
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setLimit(10);
          }}
          options={Object.entries({ all: "全部状态", ...statuses }).map(([value, label]) => ({
            value,
            label: t(label) + " (" + matches.filter((r) => value === "all" || r.state === value).length + ")",
          }))}
        />
      </SettingsListHeader>
      <SettingsCard className="tag-settings-list">
        {failed ? (
          <div role="alert" className="settings-empty-row">
            {t("无法读取整理记录。")}
            <Button size="sm" variant="ghost" onPress={() => refresh((n) => n + 1)}>
              {t("重试")}
            </Button>
          </div>
        ) : !tasks ? (
          <div className="settings-empty-row">{t("正在读取…")}</div>
        ) : (
          <>
            {visible.slice(0, limit).map((row) => (
              <div className="settings-list-row task-row" tabIndex={-1} key={row.id}>
                <div>
                  <strong title={row.title || row.url}>{row.title || row.url}</strong>
                  <span className="task-description">
                    {row.state === "complete" && row.attempts === 1
                      ? tf("{status} · {date}", { status: t(statuses[row.state]), date: formatUiDate(row.updatedAt, true) })
                      : tf("{status} · 尝试 {count} 次 · {date}", {
                          status: t(statuses[row.state]),
                          count: row.attempts,
                          date: formatUiDate(row.updatedAt, true),
                        })}
                  </span>
                  {row.state === "failed" && row.lastError && <span className="task-description">{t(row.lastError)}</span>}
                  {row.state === "failed" && !saved.enabled && <span className="task-description">{t("开启 AI 整理后可重试。")}</span>}
                </div>
                {row.state === "failed" && (
                  <Button
                    variant="muted"
                    size="sm"
                    aria-label={tf("重试整理 {name}", { name: row.title || row.url })}
                    isDisabled={busy || !saved.enabled}
                    onPress={() => void run(row.itemId)}
                  >
                    {t("重试")}
                  </Button>
                )}
              </div>
            ))}
            {!visible.length && <div className="settings-empty-row">{t("没有符合条件的任务。")}</div>}
            {visible.length > limit && <SettingsLoadMore onLoad={() => setLimit(limit + 10)} />}
          </>
        )}
      </SettingsCard>
      {!query && ["all", "failed"].includes(filter) && visible.filter((row) => row.state === "failed").length > 1 && (
        <div className="file-actions">
          <Button variant="muted" size="sm" isDisabled={!saved.enabled || busy} onPress={() => void run()}>
            {t("重试失败任务")}
          </Button>
        </div>
      )}
    </section>
  );
}
