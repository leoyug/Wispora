import { settingsExamples } from "../settings/settingsExamples";
import { representativeProduct } from "./issueArchive";
import { Field } from "@/src/components/ui/Field";
import { digestPromptLimit, digestPrompts } from "@/src/domain/digestPrompts";
import { allowsPageText, supportsVision } from "@/src/ai/digestMedia";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { digestTarget } from "@/src/ai/digestAccess";
import { saveDigestPermission } from "@/src/ai/client";
import { DigestCover } from "@/src/components/inspiration/DigestCover";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { useEffect, useState, useRef } from "react";
import {
  SettingsActions,
  SettingsDisclosure,
  SettingsReveal,
  SettingsHeader,
  SettingsRow,
  SettingsCard,
  SettingsSectionHeading,
} from "@/src/components/settings/SettingsPrimitives";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { Switch } from "@/src/components/ui/Switch";
import { Button } from "@/src/components/ui/Button";
import { KeywordInput } from "@/src/components/ui/TagInput";
import { FacetFilter } from "@/src/components/ui/FacetFilter";
import { t } from "@/src/i18n/ui";
import { ModalOverlay, Modal, Dialog } from "@/src/components/ui/Modal";

import { defaultDigestOptions, type DigestOptions } from "@/src/domain/digestOptions";
import { buildDigest, digestRangeLabel } from "@/src/domain/digest";
import { applyLocalPreferences } from "@/src/domain/localEdition";

import type { AiSettingsView } from "@/src/ai/types";
import { isLocalProvider, watchAiRevocations } from "@/src/ai/config";
import {
  digestScheduleKey,
  normalizeDigestSchedule,
  readDigestPreference,
  writeDigestPreference,
  type DigestFrequency,
} from "./digestPreferences";
import { EditionReader } from "./EditionReader";
import { digestStats, readingGroups, localStory } from "./editionView";

type Draft = DigestOptions & { frequency: DigestFrequency };
type Props = { onAi: () => void; loadAi: () => Promise<AiSettingsView> };
const demo = import.meta.env.DEV && new URLSearchParams(location.search).has("digestDemo");
const key = demo ? "digestDemo.schedule" : digestScheduleKey;

// Keep edits when moving between dashboard sections, without persisting private topics.
let pendingDraft: Draft | undefined;
let draftAuthorization: string | undefined;

function dropRevokedGrant(saved: Draft, authorization?: string) {
  if (!pendingDraft || !draftAuthorization || authorization === draftAuthorization) return;
  const local: Draft = { ...pendingDraft, ai: false, automatic: false, vision: false, generation: "local" };
  rememberDraft(samePreferences(local, saved) ? undefined : local);
}

function warnBeforeLeaving(event: BeforeUnloadEvent) {
  event.preventDefault();
  event.returnValue = true;
}

function rememberDraft(value?: Draft, authorization?: string) {
  draftAuthorization = value && authorization;
  pendingDraft = value;
  if (value) window.addEventListener("beforeunload", warnBeforeLeaving);
  else window.removeEventListener("beforeunload", warnBeforeLeaving);
}

function samePreferences(a: Draft, b: Draft | undefined) {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function DigestSettings({ onAi, loadAi }: Props) {
  const language = useAppLanguage();
  const [openPrompt, setOpenPrompt] = useState<string>();
  const [draft, setDraft] = useState<Draft>({ ...defaultDigestOptions, frequency: "weekly" });
  const defaults = digestPrompts[draft.language === "auto" ? (language === "en-US" ? "en" : "zh") : draft.language];
  const [saved, setSaved] = useState<Draft>();
  const dirty = saved && !samePreferences(draft, saved);
  const [service, setService] = useState<AiSettingsView>();
  const [authorization, setAuthorization] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const previous = useRef<Draft | undefined>(undefined);
  const target = service && digestTarget(service);
  const destination = service ? new URL(service.endpoint).host + " · " + service.model : "";
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof buildDigest>>();
  useEffect(() => {
    let live = true;
    void readDigestPreference(key)
      .then((raw) => {
        if (!live) return;
        const schedule = normalizeDigestSchedule(raw);
        setAuthorization(schedule.authorization);
        const prefs = schedule.options ?? defaultDigestOptions;
        // A legacy manual-only grant does not authorize scheduled requests.
        const ai = !!(prefs.ai && prefs.automatic && schedule.automaticSince);
        const initial: Draft = {
          ...prefs,
          frequency: schedule.frequency,
          ai,
          automatic: ai,
          generation: "local",
          vision: ai && prefs.vision,
          wholeIssue: ai && prefs.wholeIssue,
        };
        dropRevokedGrant(initial, schedule.authorization);
        if (samePreferences(initial, pendingDraft)) rememberDraft();
        setSaved(initial);
        setDraft(pendingDraft ?? initial);
      })
      .catch(() => {
        if (live) setStatus(t("读取简报设置失败"));
      });
    void loadAi()
      .then((ai) => {
        if (live && !demo && ai.model && (ai.hasApiKey || isLocalProvider(ai.provider))) {
          new URL(ai.endpoint);
          setService(ai);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (demo || !saved || !authorization) return;
    return watchAiRevocations((feature) => {
      if (feature !== "digest") return;
      const local: Draft = { ...saved, ai: false, automatic: false, vision: false, generation: "local" };
      dropRevokedGrant(local);
      previous.current = undefined;
      setSaved(local);
      setDraft(pendingDraft ?? local);
      setAuthorization(undefined);
      setConfirm(false);
      setStatus("");
    });
  }, [saved, authorization]);

  function change(patch: Partial<Draft>) {
    const next = { ...draft, ...patch };
    rememberDraft(samePreferences(next, saved) ? undefined : next, authorization);
    setDraft(next);
    setStatus("");
  }
  async function save() {
    setSaving(true);
    try {
      if (draft.ai && !service) throw new Error("No service");
      const accepted: Draft = {
        ...draft,
        wholeIssue: draft.ai && draft.automatic && draft.wholeIssue,
        headlinePrompt: draft.headlinePrompt?.trim() || undefined,
        leadPrompt: draft.leadPrompt?.trim() || undefined,
        itemPrompt: draft.itemPrompt?.trim() || undefined,
        vision: !!(draft.ai && draft.vision && service && supportsVision(service)),
        generation: "local",
      };
      await saveDigestPermission(draft.ai ? service : undefined, async () => {
        const current = normalizeDigestSchedule(await readDigestPreference(key));
        if (draft.ai && current.authorization !== authorization) {
          setAuthorization(current.authorization);
          throw new Error("Digest authorization changed");
        }
        const { frequency, ...options } = accepted;
        await writeDigestPreference(key, {
          frequency,
          automaticSince:
            draft.ai && draft.automatic && frequency !== "off"
              ? (current.authorization === target && current.frequency === frequency && current.automaticSince) ||
                Date.now()
              : undefined,
          wholeIssueGrant: accepted.wholeIssue ? target : undefined,
          visionGrant: draft.ai && draft.vision && service && supportsVision(service) ? target : undefined,
          authorization: draft.ai ? target : undefined,
          options,
          since: current.frequency === frequency ? current.since : Date.now(),
        });
      });
      setAuthorization(draft.ai ? target : undefined);
      if (pendingDraft === draft) rememberDraft();
      previous.current = undefined;
      setSaved(accepted);
      setDraft(accepted);
      setStatus(t("简报设置已保存"));
    } catch {
      setStatus(t("简报设置保存失败，请重试。"));
    } finally {
      setSaving(false);
    }
  }
  const enabled = draft.frequency !== "off";
  function toggleSchedule(on: boolean) {
    if (!on) {
      previous.current = draft;
      change({ frequency: "off", ai: false, automatic: false, vision: false, wholeIssue: false });
    } else {
      change(previous.current ?? { frequency: "weekly" });
    }
  }
  const kind = draft.frequency === "daily" ? "daily" : "weekly";
  function showExample() {
    const source = settingsExamples().filter((item) => draft.kinds.includes(item.kind));
    if (!source[0]) return;
    const local = buildDigest(kind, source[0].createdAt, source, Date.now(), draft.includePast, { focus: draft.focus });
    setPreview(applyLocalPreferences(local, draft, language === "en-US"));
  }
  const cover = preview && representativeProduct(preview);
  if (!saved)
    return (
      <div className="settings-form">
        <SettingsHeader title={t("内容简报", "settingsNav")} />
        <span role="status">{status || t("正在读取…")}</span>
      </div>
    );
  function options(name: "frequency" | "length" | "voice", title: string, choices: Record<string, string>) {
    return (
      <SettingsRow
        title={title}
        control={
          <SegmentedControl
            label={title}
            value={draft[name]}
            options={Object.entries(choices).map(([id, label]) => ({ id, label }))}
            onChange={(value) => change({ [name]: value })}
          />
        }
      />
    );
  }
  return (
    <div className="settings-form press-prefs" inert={saving}>
      {preview && (
        <ModalOverlay
          className="paper-preview"
          isOpen
          isDismissable
          onOpenChange={(open) => {
            if (!open) setPreview(undefined);
          }}
        >
          <Modal>
            <Dialog aria-label={preview.title}>
              <EditionReader
                periodEnd={preview.periodEnd}
                title={preview.title}
                cover={
                  cover?.cover.image ? (
                    <div className="digest-cover">
                      <img src={cover.cover.image} alt="" />
                    </div>
                  ) : (
                    <DigestCover digest={preview} number={1} />
                  )
                }
                coverSource={cover && { id: cover.id, name: cover.title }}
                meta={digestRangeLabel(preview) + " · " + digestStats(preview)}
                issue={t("内置样例 · 未调用 AI")}
                intro={preview.introduction}
                daily={kind === "daily"}
                groups={readingGroups(preview)}
                related={preview.retrospective.map((entry) => localStory(entry, "brief"))}
                neighbors={[]}
                offset={0}
                onBack={() => setPreview(undefined)}
              />
            </Dialog>
          </Modal>
        </ModalOverlay>
      )}
      <ConfirmDialog
        isOpen={confirm}
        variant="primary"
        raisedVariant="raisedPrimary"
        onClose={() => setConfirm(false)}
        title={t("授权 AI 简报？")}
        description={
          <>
            <p>{destination}</p>
            <p>
              {draft.wholeIssue
                ? t(
                    "每期发送全部符合条件的收藏标题和标签、关注方向及语言。超过 20 条时分批解读，再汇总短评分组，可能多次收费。开启关联时另发最多 3 条过往收藏。",
                  )
                : t("每期发送最多 20 条收藏的标题和标签、关注方向及语言。开启关联时另发最多 3 条过往收藏。")}
            </p>
            <p>{t("遵守网站排除设置。发送篇幅、语气和刊期，不发送链接、正文或摘录。服务商可能收费。")}</p>
            <p>{t("自定义提示词也会发送给 AI 服务，请勿填写敏感信息。")}</p>
            {draft.vision && service && supportsVision(service) && (
              <p>{t("最多另发一张本期精选网站的压缩截图，取自手动上传的封面，可能含私人信息或网页文字。")}</p>
            )}
            <p>{t("从本期起自动生成，浏览器重启后会补齐错过的刊期。")}</p>
          </>
        }
        confirmLabel="授权并保存"
        onConfirm={save}
      />
      <SettingsHeader
        title={t("内容简报", "settingsNav")}
        action={
          <SettingsActions disabled={!enabled || !draft.kinds.length} onPreview={showExample}>
            <Button
              variant="primary"
              raisedVariant="raisedPrimary"
              size="sm"
              isDisabled={!dirty || saving || !draft.kinds.length || (draft.ai && !service)}
              onPress={() => (draft.ai ? setConfirm(true) : void save())}
            >
              {saving ? t("保存中…") : t("保存设置")}
            </Button>
          </SettingsActions>
        }
      />
      <section className="settings-form-section">
        <SettingsSectionHeading
          title={t("启用内容简报")}
          description={status || (dirty ? t("有未保存的更改。保存后从下一期开始生效。") : undefined)}
        />
        <SettingsCard>
          <Switch
            label={t("按期生成简报")}
            description={t("按期汇总新收藏。关闭后仍可阅读往期简报。")}
            isSelected={enabled}
            onChange={toggleSchedule}
          />
        </SettingsCard>
      </section>
      <SettingsReveal>
        {enabled && (
          <div className="settings-sections">
            <section className="settings-form-section">
              <SettingsSectionHeading title={t("生成设置")} />
              <SettingsCard>
                <SettingsRow
                  title={t("生成方式")}
                  description={
                    draft.ai
                      ? t("每期自动向 AI 服务发送符合条件的收藏内容，可能产生费用。")
                      : t("在当前浏览器中汇总收藏，不发送给 AI 服务。")
                  }
                  control={
                    <SegmentedControl<"local" | "ai">
                      label={t("生成方式")}
                      value={draft.ai ? "ai" : "local"}
                      options={[
                        { id: "local", label: t("本地生成") },
                        { id: "ai", label: t("AI 生成") },
                      ]}
                      onChange={(value) => change({ ai: value === "ai", automatic: value === "ai" })}
                    />
                  }
                />
                {draft.ai && !service && (
                  <SettingsRow
                    title={t("尚未连接 AI 服务")}
                    control={
                      <Button size="sm" variant="muted" onPress={onAi}>
                        {t("连接 AI 服务")}
                      </Button>
                    }
                  />
                )}
                {options("frequency", t("生成频率"), { weekly: t("每周"), daily: t("每天") })}
                <SettingsRow
                  title={t("生成语言")}
                  description={t("跟随界面时，简报使用当前界面语言，收藏原文保持不变。")}
                  control={
                    <SelectMenu<Draft["language"]>
                      label={t("生成语言")}
                      value={draft.language}
                      options={[
                        { value: "auto", label: t("跟随界面") },
                        { value: "zh", label: t("中文") },
                        { value: "en", label: "English" },
                      ]}
                      onChange={(language) => change({ language })}
                    />
                  }
                />
              </SettingsCard>
            </section>
            <section className="settings-form-section">
              <SettingsSectionHeading title={t("内容偏好", "settingsSection")} />
              <SettingsCard>
                <SettingsRow
                  title={t("内容类型")}
                  description={t("可多选，至少保留一种内容类型。")}
                  control={
                    <FacetFilter
                      presentation="select"
                      label={t("内容类型")}
                      disallowEmptySelection
                      options={defaultDigestOptions.kinds.map((id) => ({
                        id,
                        label: t({ website: "网站", article: "文章", follow: "关注源" }[id]),
                      }))}
                      selectedValues={draft.kinds}
                      onChange={(values) => change({ kinds: values as Draft["kinds"] })}
                    />
                  }
                />
                <SettingsRow
                  title={t("关注方向")}
                  description={t("用空格、逗号或回车分隔关键词。优先展示匹配的收藏。")}
                >
                  <KeywordInput
                    label={t("关注方向")}
                    maxLength={300}
                    placeholder={t("留空时自动提炼重点")}
                    defaultValue={draft.focus}
                    onChange={(focus) => change({ focus })}
                  />
                </SettingsRow>
                <Switch
                  label={t("关联过往收藏")}
                  description={t("从过往收藏中找出相关内容。关闭后只使用本期收藏。")}
                  isSelected={draft.includePast}
                  onChange={(includePast) => change({ includePast })}
                />
              </SettingsCard>
            </section>

            <SettingsReveal>
              {draft.ai && (
                <section className="settings-form-section">
                  <SettingsSectionHeading title={t("生成偏好")} />
                  <SettingsCard>
                    {options("length", t("篇幅"), { brief: t("精简"), standard: t("标准"), rich: t("详细") })}
                    <SettingsRow
                      title={t("语气")}
                      control={
                        <SelectMenu<Draft["voice"]>
                          label={t("语气")}
                          value={draft.voice}
                          options={[
                            { value: "friendly", label: t("轻松分享") },
                            { value: "neutral", label: t("客观介绍") },
                            { value: "editor", label: t("编辑点评") },
                          ]}
                          onChange={(voice) => change({ voice })}
                        />
                      }
                    />
                    <Switch
                      label={t("分析整期收藏")}
                      description={t("默认最多分析 20 条。开启后分批分析全部收藏，可能增加费用。")}
                      isSelected={draft.wholeIssue}
                      onChange={(wholeIssue) => change({ wholeIssue })}
                    />
                    <Switch
                      label={t("允许 AI 分析收藏截图")}
                      description={
                        service && supportsVision(service)
                          ? t("最多另发一张本期精选网站的压缩截图，取自手动上传的封面，可能含私人信息或网页文字。")
                          : !service || !allowsPageText(service)
                            ? t("请先在「AI 整理」中开启「发送网页正文」。")
                            : t("请在「提供商」中获取模型并保存，选择支持图片输入的模型。")
                      }
                      isDisabled={!draft.vision && (!service || !supportsVision(service))}
                      isSelected={draft.vision}
                      onChange={(vision) => change({ vision })}
                    />

                    <SettingsDisclosure
                      title={t("简报提示词")}
                      description={t("告诉 AI 你希望它怎么写。留空时，AI 会按默认方式撰写。")}
                    >
                      {(
                        [
                          [
                            "headlinePrompt",
                            t("简报标题"),
                            t("每期简报最上方的标题。"),
                            t("例如，用一句短话概括本期主题，不加感叹号。"),
                          ],
                          [
                            "leadPrompt",
                            t("简报列表里的简介"),
                            t("读者打开简报前，在列表里看到的介绍。"),
                            t("例如，优先介绍本期最实用的两个工具。"),
                          ],
                          [
                            "itemPrompt",
                            t("每条收藏的介绍"),
                            t("打开简报后，每条收藏下方的推荐理由。"),
                            t("例如，先说它能解决什么问题，再举一个使用场景。"),
                          ],
                        ] as const
                      ).map(([field, title, description, placeholder]) => (
                        <SettingsRow key={field} title={title} description={description} control={
                          <div className="digest-prompt-actions">
                            {draft[field] && <Button variant="ghost" size="sm" onPress={({ target }) => {
                              change({ [field]: undefined });
                              target.closest(".settings-card-row")?.querySelector("textarea")?.focus();
                            }}>
                              {t("恢复默认")}
                            </Button>}
                            <Button variant="muted" size="sm" aria-expanded={openPrompt === field}
                              onPress={() => setOpenPrompt(openPrompt === field ? undefined : field)}>
                              {t(openPrompt === field ? "收起" : "查看默认提示词")}
                            </Button>
                          </div>
                        }>
                          <SettingsReveal>
                            {openPrompt === field && <div className="digest-default-prompt">
                              <p>{defaults[field]}</p>
                              <Button size="sm" variant="contrast" raisedVariant="raisedContrast" onPress={({ target }) => {
                                change({ [field]: defaults[field] });
                                target.closest(".settings-card-row")?.querySelector("textarea")?.focus();
                                setOpenPrompt(undefined);
                              }}>{t("使用此提示词")}</Button>
                            </div>}
                          </SettingsReveal>
                          <Field
                            multiline
                            hideLabel
                            label={title}
                            rows={3}
                            maxLength={digestPromptLimit}
                            placeholder={placeholder}
                            value={draft[field] ?? ""}
                            onChange={(value) => change({ [field]: value || undefined })}
                          />
                        </SettingsRow>
                      ))}
                    </SettingsDisclosure>
                  </SettingsCard>
                </section>
              )}
            </SettingsReveal>
          </div>
        )}
      </SettingsReveal>
    </div>
  );
}
