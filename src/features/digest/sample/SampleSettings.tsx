import { useAppLanguage } from "@/src/i18n/useLanguage";
import { useState } from "react";
import { SettingsHeader, SettingsRow, SettingsCard } from "@/src/components/settings/SettingsPrimitives";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { Switch } from "@/src/components/ui/Switch";
import { Button } from "@/src/components/ui/Button";
import { Field } from "@/src/components/ui/Field";
import { Checkbox, CheckboxField, CheckboxGroup } from "@/src/components/ui/Checkbox";
import { t } from "@/src/i18n/ui";
import { cover, voices } from "./data";

const key = "digestDemo.preferences";
const defaults = {
  style: "0",
  size: "1",
  voice: "0",
  frequency: "0",
  language: "0",
  generation: "0",
  past: true,
  vision: false,
  ai: false,
  kinds: ["website", "article", "follow"],
  focus: "",
};
function read() {
  try {
    return { ...defaults, ...JSON.parse(localStorage.getItem(key) ?? "{}") } as typeof defaults;
  } catch {
    return defaults;
  }
}
export default function SampleSettings() {
  const [draft, setDraft] = useState(read);
  const [status, setStatus] = useState("");
  function change(patch: Partial<typeof defaults>) {
    setDraft({ ...draft, ...patch });
    setStatus("");
  }
  function options(name: "size" | "voice" | "frequency" | "language" | "generation", label: string, labels: string[]) {
    return (
      <SettingsRow
        title={label}
        control={
          <SegmentedControl
            value={draft[name]}
            label={label}
            options={labels.map((label, i) => ({ id: String(i), label }))}
            onChange={(value) => change({ [name]: value })}
          />
        }
      />
    );
  }
  const language = useAppLanguage();
  const english = draft.language === "2" || (draft.language === "0" && language === "en-US");
  const v = english
    ? [
        "My eye went straight to the little note in the middle of the collage.",
        "Readymag places its main action on a white panel over the collage.",
        "The quiet centre gives the headline room to stand out against a busy background.",
        "Try keeping just one invitation on the white panel of an event page.",
        "Then move the supporting graphics to the edges and check where your eye lands first.",
      ]
    : voices.a4!;
  const sample = [
    v[Number(draft.voice)],
    (draft.size === "2" && v[draft.voice === "1" ? 2 : 1]) || (draft.size === "1" && draft.voice !== "2" && v[2]),
    draft.size !== "0" && v[3],
    draft.size === "2" && v[4],
  ]
    .filter(Boolean)
    .join(english ? " " : "");
  return (
    <div className="settings-form press-prefs">
      <SettingsHeader
        title={t("内容简报")}
        description={t("以下偏好从下一期开始生效。已生成的简报保留原来的封面和正文。")}
        action={
          <Button variant="ghost" onPress={() => (location.hash = "digests")}>
            {t("返回简报列表")}
          </Button>
        }
      />
      <section>
        <h2>{t("封面样式")}</h2>
        <div className="press-choices">
          {[t("编辑拼贴"), t("主题艺术")].map((label, i) => (
            <button key={i} aria-pressed={draft.style === String(i)} onClick={() => change({ style: String(i) })}>
              <img src={cover(i ? "art" : 28)} alt="" />
              {label}
            </button>
          ))}
        </div>
      </section>
      <SettingsCard>
        {options("size", t("篇幅"), [t("简略"), t("标准"), t("丰富")])}
        {options("voice", t("语气"), [t("轻松分享"), t("客观介绍"), t("编辑点评")])}
        <div className="press-example">
          <small>Readymag · {t("效果预览")}</small>
          <p>{sample}</p>
        </div>
      </SettingsCard>
      <section>
        <h2>{t("生成偏好")}</h2>
        <SettingsCard>
          {options("frequency", t("生成频率"), [t("每周"), t("每天"), t("关闭", "digest-frequency")])}
          {options("language", t("语言"), [t("跟随界面"), t("中文"), "English"])}
          {options("generation", t("封面生成"), [t("本地生成"), t("AI 生成")])}
          <div className="press-fields">
            <CheckboxGroup label={t("内容类型")} value={draft.kinds} onChange={(kinds) => change({ kinds })}>
              <CheckboxField value="website">
                <Checkbox>{t("网站")}</Checkbox>
              </CheckboxField>
              <CheckboxField value="article">
                <Checkbox>{t("文章")}</Checkbox>
              </CheckboxField>
              <CheckboxField value="follow">
                <Checkbox>{t("关注源")}</Checkbox>
              </CheckboxField>
            </CheckboxGroup>
            <Field
              label={t("关注方向")}
              placeholder={t("留空时自动提炼重点")}
              value={draft.focus}
              onChange={(focus) => change({ focus })}
            />
            <Switch label={t("关联过往收藏")} isSelected={draft.past} onChange={(past) => change({ past })} />
            <Switch label={t("AI 简报")} isSelected={draft.ai} onChange={(ai) => change({ ai })} />
            <Switch
              label={t("允许 AI 分析收藏截图")}
              isSelected={draft.vision}
              onChange={(vision) => change({ vision })}
            />
          </div>
        </SettingsCard>
      </section>
      <footer>
        <span role="status">
          {!draft.kinds.length
            ? t("请至少选择一种内容类型")
            : status || t("样刊仅保存本机偏好，不会发送数据或自动出刊。")}
        </span>
        <Button
          variant="primary"
          isDisabled={!draft.kinds.length}
          onPress={() => {
            try {
              localStorage.setItem(key, JSON.stringify(draft));
              setStatus(t("样刊偏好已保存"));
            } catch {
              setStatus(t("简报设置保存失败，请重试。"));
            }
          }}
        >
          {t("保存设置")}
        </Button>
      </footer>
    </div>
  );
}
