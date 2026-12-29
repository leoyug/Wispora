import { Field } from "@/src/components/ui/Field";
import { digestPrompts, digestPromptLimit } from "@/src/domain/digestPrompts";
import { imageModels } from "@/src/ai/mediaCapabilities";
import { SparklesIcon } from "@/src/components/ui/icons";
import { allowsPageText, supportsVision, supportsCover } from "@/src/ai/digestMedia";
import { ConfirmDialog } from "@/src/components/ui/ConfirmDialog";
import { digestConfirmation, digestTarget } from "@/src/ai/digestAccess";
import { requestDigestPreview, saveDigestPermission } from "@/src/ai/client";
import { DigestEditionLayout } from "@/src/components/inspiration/DigestEditionCard";
import { ArrowRight } from "kubai-icons-react/line";
import { DigestCollage } from "@/src/components/inspiration/DigestCollage";
import { DigestCover } from "@/src/components/inspiration/DigestCover";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { useEffect, useState } from "react";
import {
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
import { RadioGroup } from "@/src/components/ui/RadioGroup";
import { FacetFilter } from "@/src/components/ui/FacetFilter";
import { t, tf } from "@/src/i18n/ui";
import { ModalOverlay, Modal, Dialog } from "@/src/components/ui/Modal";

import { defaultDigestOptions, type DigestOptions } from "@/src/domain/digestOptions";
import { snapshotDigestEntry, buildDigest, digestRangeLabel } from "@/src/domain/digest";
import { applyLocalPreferences } from "@/src/domain/localEdition";
import type { LibraryItem } from "@/src/domain/inspiration";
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
type Props = { items: LibraryItem[]; onAi: () => void; loadAi: () => Promise<AiSettingsView> };
const sampleNumber = (style?: Draft["style"]) => style === "art" ? 28 : 29;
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

export function DigestSettings({ items, onAi, loadAi }: Props) {
  const language = useAppLanguage();
  const [draft, setDraft] = useState<Draft>({ ...defaultDigestOptions, frequency: "weekly" });
  const [saved, setSaved] = useState<Draft>();
  const dirty = saved && !samePreferences(draft, saved);
  const [previewError, setPreviewError] = useState("");
  const [service, setService] = useState<AiSettingsView>();
  const [authorization, setAuthorization] = useState<string>();
  const [confirm, setConfirm] = useState<"enable" | "preview">();
  const [result, setResult] = useState("");
  const covers = service ? imageModels(service) : [];
  const preferredCover = covers.find(id => id.endsWith("gpt-image-2.5-flare")) ?? covers[0];
  const connected = !!service;
  const target = service && digestTarget(service);
  const destination = service ? new URL(service.endpoint).host + " · " + service.model : "";
  const [showPrompts, setShowPrompts] = useState(false);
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
        const initial = { ...(schedule.options ?? defaultDigestOptions), frequency: schedule.frequency };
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
    return watchAiRevocations(feature => {
      if (feature !== "digest") return;
      const local: Draft = { ...saved, ai: false, automatic: false, vision: false, generation: "local" };
      dropRevokedGrant(local);
      setSaved(local);
      setDraft(pendingDraft ?? local);
      setAuthorization(undefined);
      setConfirm(undefined);
      setStatus("");
      setResult("");
    });
  }, [saved, authorization]);

  function change(patch: Partial<Draft>) {
    const next = { ...draft, ...patch };
    rememberDraft(samePreferences(next, saved) ? undefined : next, authorization);
    setDraft(next);
    setPreviewError("");
    setStatus("");
    setResult("");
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
        generation: draft.ai && covers.includes(draft.imageModel) ? draft.generation : "local",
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
          imageGrant:
            accepted.generation === "ai"
              ? JSON.stringify([target, draft.imageModel])
              : undefined,
          authorization: draft.ai ? target : undefined,
          options,
          since: current.frequency === frequency ? current.since : Date.now(),
        });
      });
      setAuthorization(draft.ai ? target : undefined);
      if (pendingDraft === draft) rememberDraft();
      setSaved(accepted);
      setDraft(accepted);
      setStatus(t("简报设置已保存"));
    } catch {
      setStatus(t("简报设置保存失败，请重试。"));
    } finally {
      setSaving(false);
    }
  }
  async function sendPreview() {
    setSaving(true);
    setResult("");
    try {
      const confirmation = digestConfirmation({ frequency: draft.frequency, options: draft, authorization });
      const generated = await requestDigestPreview(confirmation);
      if (!generated) throw new Error();
      const ids = new Set(generated.entries);
      const local = buildDigest(
        kind,
        generated.periodStart,
        items.filter((item) => ids.has(item.id)),
        Date.now(),
        false,
      );
      if (draft.includePast)
        local.retrospective = items
          .filter(
            (item) =>
              generated.retrospective.includes(item.id) && !item.archivedAt && item.createdAt < local.periodStart,
          )
          .map(snapshotDigestEntry);
      if (
        local.entries.length !== generated.entries.length ||
        local.retrospective.length !== generated.retrospective.length
      )
        throw new Error();
      setPreview({
        ...local,
        generatedCover: generated.generatedCover,
        coverStyle: draft.style,
        title: generated.title,
        introduction: generated.introduction,
        editorial: generated.editorial,
      });
    } catch {
      setResult(t("AI 简报生成失败或来源校验未通过。请检查服务、授权及收藏范围。"));
    } finally {
      setSaving(false);
    }
  }
  const english = draft.language === "en" || (draft.language === "auto" && language === "en-US");
  const defaults = digestPrompts[english ? "en" : "zh"];
  const kind = draft.frequency === "daily" ? "daily" : "weekly";
  async function showPreview() {
    const source = import.meta.env.DEV && demo ? (await import("./sample/data")).previewItems() : items;
    const selected = source
      .filter((i) => !i.archivedAt && draft.kinds.includes(i.kind))
      .sort((a, b) => b.createdAt - a.createdAt);
    if (!selected[0]) {
      setPreviewError(t("没有符合条件的近期收藏"));
      return;
    }
    const local = buildDigest(kind, selected[0].createdAt, selected, Date.now(), draft.includePast, {
      focus: draft.focus,
    });
    if (!local.entries.length) {
      setPreviewError(t("没有符合条件的近期收藏"));
      return;
    }
    setPreview(applyLocalPreferences(local, draft, english));
  }
  if (!saved) return (
    <>
      <SettingsHeader title={t("内容简报", "settingsNav")} action={
        <Button variant="primary" raisedVariant="raisedPrimary" size="sm" isDisabled>{t("保存设置")}</Button>
      } />
      {status ? <p role="alert">{status}</p> : <span className="sr-only" role="status">{t("正在读取…")}</span>}
    </>
  );
  const previewStates =
    preview && !demo
      ? new Map(items.map((item) => [item.id, item.archivedAt ? "archived" : "active"] as const))
      : undefined;
  const reader =
    preview &&
    (
      <ModalOverlay className="paper-preview" isOpen onOpenChange={(open) => { if (!open) setPreview(undefined); }}>
      <Modal>
      <Dialog aria-label={preview.title}>
      <EditionReader
        periodEnd={preview.periodEnd}
        cover={<DigestCover digest={preview} number={sampleNumber(preview.coverStyle)} />}
        title={preview.title}
        meta={digestRangeLabel(preview) + " · " + digestStats(preview)}
        issue={preview.editorial ? t("AI 简报预览") : t("本地预览")}
        closing={preview.editorial?.closing}
        intro={preview.introduction}
        daily={kind === "daily"}
        groups={readingGroups(preview, previewStates)}
        related={preview.retrospective.map((e) => localStory(e, "brief", previewStates))}
        neighbors={[]}
        offset={0}
        onBack={() => setPreview(undefined)}
      />
      </Dialog>
      </Modal>
      </ModalOverlay>
    );
  function options(
    name: "length" | "voice" | "generation" | "frequency",
    title: string,
    choices: Record<string, string>,
  ) {
    return (
      <SettingsRow
        title={title}
        description={
          {
            length: t("精简版缩短条目介绍，详细版在导读中提及更多收藏。"),
            voice: t("选择简报介绍收藏时的表达方式。"),
            frequency: t("按周或按天汇总新增收藏。没有新增收藏时跳过该期。"),
            generation: t("选择「AI 生成」后，可在下方选择生图模型。生成失败时使用本地封面。"),
          }[name]
        }
        control={
          <SegmentedControl
            label={title}
            value={draft[name]}
            options={Object.entries(choices).map(([id, label]) => ({ id, label }))}
            onChange={(v) =>
              change({ [name]: v, ...(name === "generation" && v === "ai" && !covers.includes(draft.imageModel) ? { imageModel: preferredCover! } : {}), ...(name === "frequency" && v === "off" ? { automatic: false } : {}) })
            }
          />
        }
      />
    );
  }
  const daily = kind === "daily";
  const samplePeriod = (style: Draft["style"]) => {
    const day = daily ? (style === "art" ? 12 : 17) : 14;
    return {
      periodStart: new Date(2026, 11, day).getTime(),
      periodEnd: new Date(2026, 11, day + (daily ? 1 : 7)).getTime(),
    };
  };
  const title = english ? "The first mark on a blank canvas" : "从空白画布到第一笔";
  const cover = (style: Draft["style"]) => (
    <DigestCollage
      kind={kind}
      number={sampleNumber(style)}
      art={style === "art"}
      topic="DRAW"
      photos={[{ image: "/assets/covers/digest/paper.jpg" }, { image: "/assets/covers/digest/spline.jpg" }]}
      {...samplePeriod(style)}
    />
  );

  // The selected output language can differ from the settings UI language.
  const example = english
    ? {
        friendly: "When you open a blank canvas, do you reach for a tool or look for an example first?",
        neutral: "Paper and Spline introduce their design tools through examples and an invitation to start creating.",
        editor: "A good first screen gives you a reason to make that first mark. Paper and Spline take different routes.",
      }
    : {
        friendly: "打开一张空白画布，你会先找工具，还是先翻几个例子？",
        neutral: "Paper 和 Spline 在首页展示设计作品，也给出了开始创作的入口。",
        editor: "好的首页让人想动手画下第一笔。Paper 和 Spline 给出了两种不同的开场。",
      };
  const extra = english
    ? "Paper leaves room around the canvas, while Spline sets its examples against a dark background."
    : "Paper 在画布四周留出空白，Spline 则用深色背景衬托作品。";
  const detail = english
    ? "Compare where each page puts its first action."
    : "再看看两个页面把第一步操作放在了哪里。";
  return (
    <div className="settings-form press-prefs" inert={saving}>
      {reader}
      <ConfirmDialog
        isOpen={!!confirm}
        variant="primary" raisedVariant={confirm === "preview" ? "raisedContrast" : "raisedPrimary"}
        onClose={() => setConfirm(undefined)}
        title={confirm === "preview" ? t("发送收藏并预览 AI 简报？") : t("授权 AI 简报？")}
        description={
          <>
            <p>{destination}</p>
            <p>
              {confirm === "enable" && draft.automatic
                ? draft.wholeIssue
                  ? t("每期发送全部符合条件的收藏标题和标签、关注方向及语言。超过 20 条时分批解读，再汇总短评分组，可能多次收费。开启关联时另发最多 3 条过往收藏。")
                  : t("每期发送最多 20 条收藏的标题和标签、关注方向及语言。开启关联时另发最多 3 条过往收藏。")
                : draft.includePast
                  ? t("发送最近一期最多 20 条及过往最多 3 条收藏的标题、标签，以及关注方向和语言。")
                  : t("仅发送最近一期最多 20 条收藏的标题、标签，以及关注方向和语言。")}
            </p>
            <p>{t("遵守网站排除设置。发送篇幅、语气和刊期，不发送链接、正文或摘录。服务商可能收费。")}</p>
            {draft.vision && service && supportsVision(service) && (
              <p>{t("最多另发一张本期精选网站的压缩截图，取自手动上传的封面，可能含私人信息或网页文字。")}</p>
            )}
            {draft.generation === "ai" && covers.includes(draft.imageModel) && (
              <p>
                {draft.imageModel} · {t("另付费生成一张封面，仅发送预设视觉描述，不发送截图或收藏原文。")}
              </p>
            )}
            {confirm === "enable" && (
              <p>
                {draft.automatic
                  ? t("从本期起自动生成，浏览器重启后会补齐错过的刊期。")
                  : t("本次只保存授权，不发送收藏。")}
              </p>
            )}
          </>
        }
        pendingLabel={confirm === "preview" ? t("正在生成简报…") : undefined}
        confirmLabel={confirm === "preview" ? "发送并预览" : "授权并保存"}
        onConfirm={confirm === "preview" ? sendPreview : save}
      />
      <SettingsHeader
        title={t("内容简报", "settingsNav")}
        action={
          <Button
            variant="primary" raisedVariant="raisedPrimary"
            size="sm"
            isDisabled={!dirty || saving || !draft.kinds.length}
            onPress={() =>
              draft.ai &&
              target &&
              (target !== authorization || draft.automatic || draft.vision || draft.generation === "ai")
                ? setConfirm("enable")
                : save()
            }
          >
            {saving ? t("保存中…") : t("保存设置")}
          </Button>
        }
      />
      <span className="sr-only" role="status">
        {status}
      </span>
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("生成设置")}
          description={
            status ||
            (dirty
              ? t("有未保存的更改。保存后从下一期开始生效。")
              : t("以下偏好从下一期开始生效。已生成的简报保留原来的封面和正文。"))
          }
        />
        <SettingsCard>
          {options("frequency", t("生成频率"), {
            weekly: t("每周"),
            daily: t("每天"),
            off: t("关闭", "digest-frequency"),
          })}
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
          <SettingsRow title={t("关注方向")} description={t("用空格、逗号或回车分隔关键词。优先展示匹配的收藏。")}>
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
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("简报样式")} />
        <SettingsCard>
          <SettingsRow
            title={t("封面样式")}
            description={
              draft.style === "art" ? t("主题艺术用图形和色彩突出本期主题。") : t("编辑拼贴将收藏截图组合成封面。")
            }
            control={
              <RadioGroup<Draft["style"]>
                label={t("封面样式")}
                className="appearance-theme-options digest-styles"
                orientation="horizontal"
                value={draft.style}
                options={[
                  { value: "collage", label: t("编辑拼贴") },
                  { value: "art", label: t("主题艺术") },
                ]}
                onChange={(style) => change({ style })}
                renderOption={(option) => (
                  <>
                    <div aria-hidden="true" className="theme-preview">
                      {cover(option.value)}
                    </div>
                    <span>{option.label}</span>
                  </>
                )}
              />
            }
          />
          {options("length", t("篇幅"), { brief: t("精简"), standard: t("标准"), rich: t("详细") })}
          {options("voice", t("语气"), { friendly: t("轻松分享"), neutral: t("客观介绍"), editor: t("编辑点评") })}
        </SettingsCard>
      </section>
      <section className="settings-form-section">
        <SettingsSectionHeading
          title={t("简报样式预览")}
          description={
            demo ? t("样刊仅保存本机偏好，不会发送数据或自动出刊。") : t("预览使用近期收藏，不会写入往期简报。")
          }
        />
        <div className="press-example" lang={english ? "en-US" : "zh-CN"}>
          <DigestEditionLayout
            featured
            kind={kind}
            number={sampleNumber(draft.style)}
            unread={false}
            title={title}
            date={digestRangeLabel({ kind, ...samplePeriod(draft.style) })}
            cover={cover(draft.style)}
            introduction={[example[draft.voice], draft.length !== "brief" && extra, draft.length === "rich" && detail]
              .filter(Boolean)
              .join(english ? " " : "")}
            metadata={tf("{count} 条收藏 · 约 {minutes} 分钟阅读", { count: 8, minutes: 4 })}
            previewAction={
              <Button
                variant="contrast"
                className="press-read"
                isDisabled={!draft.kinds.length || saving}
                onPress={showPreview}
              >
                {t("查看完整预览")}
                <ArrowRight size={18} aria-hidden="true" />
              </Button>
            }
          />
        </div>
        {previewError && (
          <span role="alert" className="form-error">
            {previewError}
          </span>
        )}
      </section>
      <section className="settings-form-section">
        <SettingsSectionHeading
          title={t("AI 简报")}
          description={
            demo
              ? t("样刊仅保存本机偏好，不会发送数据或自动出刊。")
              : t("AI 简报独立于单条整理。可单次预览，也可授权自动生成。")
          }
        />
        <SettingsCard className="ai-settings-card">
          {!connected && (
            <SettingsRow
              title={t("尚未连接 AI 服务")}
              control={
                <Button variant="muted" size="sm" onPress={onAi}>
                  {t("连接 AI 服务")}
                </Button>
              }
            />
          )}
          {(connected || draft.ai) && (
            <Switch
              label={t("AI 简报")}
              description={destination || undefined}
              isSelected={draft.ai}
              onChange={(ai) => change(ai ? { ai } : { ai, automatic: false, vision: false, generation: "local" })}
            />
          )}
          {connected && draft.ai && (
            <Switch
              label={t("自动生成 AI 简报")}
              description={t("每期结束后自动发送，可能产生费用。关闭生成频率时暂停。")}
              isDisabled={draft.frequency === "off"}
              isSelected={draft.automatic}
              onChange={(automatic) => change({ automatic })}
            />
          )}
          {connected && draft.ai && draft.automatic && (
            <Switch
              label={t("分析整期收藏")}
              description={t("超过 20 条时分批解读并统一分组，可能增加费用。关闭后每期最多分析 20 条。")}
              isSelected={draft.wholeIssue}
              onChange={(wholeIssue) => change({ wholeIssue })}
            />
          )}
          {connected && draft.ai && (
            <SettingsRow
              title={t("AI 简报预览")}
              description={
                dirty
                  ? t("请先保存设置。")
                  : target !== authorization
                    ? t("服务已更改，请重新授权。")
                    : t("仅在确认后发送，不保存到往期简报。")
              }
              control={
                <Button
                  variant="muted"
                  raisedVariant={target === authorization ? "raisedContrast" : undefined}
                  size="sm"
                  isDisabled={dirty || saving}
                  onPress={() => setConfirm(target === authorization ? "preview" : "enable")}
                >
                  <SparklesIcon size={18} aria-hidden="true" />
                  {target !== authorization ? t("重新授权") : t("生成 AI 预览")}
                </Button>
              }
            >
              {result && (
                <div role="status">
                  {result}{" "}
                  <Button variant="muted" size="sm" onPress={showPreview}>
                    {t("本地预览")}
                  </Button>
                </div>
              )}
            </SettingsRow>
          )}
          {connected && draft.ai && (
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
          )}
          {draft.ai &&
            connected &&
            service &&
            (supportsCover(service) ? (
              <>
                {options("generation", t("封面生成"), { local: t("本地生成"), ai: t("AI 生成") })}
                {draft.generation === "ai" &&
                  <SettingsRow title={t("生图模型")} description={t("每期最多生成一张，另行计费。")}
                    control={<SelectMenu label={t("生图模型")} value={draft.imageModel}
                      className="digest-image-model" options={covers.map(value => ({ value, label: value }))}
                      onChange={imageModel => change({ imageModel })} />} />}
              </>
            ) : (
              <SettingsRow
                title={t("封面生成")}
                description={t("未找到支持图片输出的模型。可在「提供商」中刷新模型并保存。")}
                control={t("本地生成")}
              />
            ))}
        </SettingsCard>
      </section>
      <section className="settings-form-section">
        <SettingsCard className="ai-settings-card">
          <SettingsRow
            title={t("简报提示词")}
            description={t("保存后用于 AI 预览和新刊。提示词会发送给所选 AI 服务，请勿填写敏感信息。")}
            control={
              <Button variant="muted" size="sm" aria-expanded={showPrompts} onPress={() => setShowPrompts(!showPrompts)}>
                {showPrompts ? t("收起") : t("查看与编辑")}
              </Button>
            }
          />
          {showPrompts && ([
            ["headlinePrompt", t("标题提示词"), t("默认提示词跟随简报语言。留空保存可恢复默认。")],
            ["leadPrompt", t("列表导读提示词"), t("可调整选品和短名规则。列表格式与总数由系统处理，正文导语不受影响。")],
            ["itemPrompt", t("单项描述提示词"), t("控制详情中每条收藏的推荐理由和写法。素材不足时只显示标题。")],
          ] as const).map(([field, title, description]) => {
            return (
              <SettingsRow key={field} title={title}
                description={description}
                control={
                  <Button variant="muted" size="sm" isDisabled={saving || draft[field] === undefined}
                    aria-label={tf("恢复默认：{title}", { title })} onPress={() => change({ [field]: undefined })}>
                    {t("恢复默认")}
                  </Button>
                }>
                <Field multiline hideLabel label={title} rows={7} maxLength={digestPromptLimit}
                  isDisabled={saving || !saved} value={draft[field] ?? defaults[field]}
                  onChange={value => change({ [field]: value === defaults[field] ? undefined : value })} />
              </SettingsRow>
            );
          })}
        </SettingsCard>
      </section>
    </div>
  );
}
