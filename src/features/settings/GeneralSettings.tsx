import { InlineHelp } from "@/src/components/ui/InlineHelp";
import { setLanguagePreference, type LanguagePreference } from "@/src/i18n/language";
import { useLanguagePreference } from "@/src/i18n/useLanguage";
import { SettingsHeader, SettingsSectionHeading, SettingsCard, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { SegmentedControl } from "@/src/components/ui/SegmentedControl";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Switch } from "@/src/components/ui/Switch";
import { useToast } from "@/src/components/ui/Toast";
import { t } from "@/src/i18n/ui";
import { choices, saveGeneral, useGeneralPreferences, type GeneralPreferences } from "@/src/lib/generalPreferences";

const languageOptions: ReadonlyArray<{ value: LanguagePreference; label: string }> = [
  { value: "system", label: "跟随系统" },
  { value: "zh-CN", label: "中文" },
  { value: "en-US", label: "English" },
];

export function GeneralSettings() {
  const language = useLanguagePreference();
  const prefs = useGeneralPreferences();
  const { showToast } = useToast();
  function change(patch: Partial<GeneralPreferences>) {
    void saveGeneral({ ...prefs, ...patch }).catch(() => showToast(t("保存失败，请稍后重试。"), { tone: "danger" }));
  }
  function select(name: keyof typeof choices, title: string, description?: React.ReactNode) {
    const options = Object.entries(choices[name]).map(([value, label]) => ({ value, label: t(label) }));
    const onChange = (value: string) => change({ [name]: value });
    const fixed = name === "sort" || name === "action" || name === "tab";
    return <SettingsRow title={title} description={description} control={fixed
      ? <SegmentedControl label={title} value={prefs[name]} options={options.map(({ value, label }) => ({ id: value, label }))} onChange={onChange} />
      : <SelectMenu className="settings-select-menu" label={title} value={prefs[name]} options={options} onChange={onChange} />
    } />;
  }
  return <div className="settings-form">
    <SettingsHeader title={t("通用", "settingsNav")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("工作台")} />
      <SettingsCard>
        <SettingsRow
          title={t("界面语言")}
          description={<>
            {t("已保存的内容不变。")}{" "}
            <InlineHelp label={t("AI 语言设置")}>{t("AI 默认跟随界面语言。你可以在「AI 整理」中单独选择输出语言。")}</InlineHelp>
          </>}
          control={
            <SelectMenu label={t("界面语言")} value={language} options={languageOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={(next) => void setLanguagePreference(next)} />
          }
        />
        {select("start", t("启动位置"))}
        {select("layout", t("默认排列"))}
        {select("sort", t("默认排序"))}
        <Switch className="settings-option-switch" label={t("记住浏览状态")}
          description={t("重新打开时恢复排列和排序，回到原位置还会恢复搜索和筛选。")}
          isSelected={prefs.remember} onChange={(remember) => change({ remember })} />
      </SettingsCard>
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("打开收藏", "settingsSection")} />
      <SettingsCard>
        {select("action", t("点击卡片"))}
        {select("tab", t("打开网页方式"), <InlineHelp label={t("前台和后台有什么区别？")}>{t("前台打开会立即切换到新标签页，后台打开会让你留在当前页。")}</InlineHelp>)}
      </SettingsCard>
    </section>
  </div>;
}
