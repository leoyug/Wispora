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
  function select(name: keyof typeof choices, title: string, description?: string) {
    const options = Object.entries(choices[name]).map(([value, label]) => ({ value, label: t(label) }));
    const onChange = (value: string) => change({ [name]: value });
    const fixed = name === "sort" || name === "action" || name === "tab";
    return <SettingsRow title={title} description={description} control={fixed
      ? <SegmentedControl label={title} value={prefs[name]} options={options.map(({ value, label }) => ({ id: value, label }))} onChange={onChange} />
      : <SelectMenu className="settings-select-menu" label={title} value={prefs[name]} options={options} onChange={onChange} />
    } />;
  }
  return <div className="settings-form">
    <SettingsHeader title={t("通用")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("工作台")} />
      <SettingsCard>
        <SettingsRow
          title={t("界面语言")}
          description={t("AI 默认跟随界面语言，也可在「AI 功能」中单独设置。已保存的内容保持不变。")}
          control={
            <SelectMenu label={t("界面语言")} value={language} options={languageOptions.map((option) => ({ ...option, label: t(option.label) }))} onChange={(next) => void setLanguagePreference(next)} />
          }
        />
        {select("start", t("启动位置"))}
        {select("layout", t("默认排列"))}
        {select("sort", t("默认排序"))}
        <Switch className="settings-option-switch" label={t("记住浏览状态")}
          description={t("下次打开时恢复上次的排列和排序。回到同一位置时，也会恢复搜索和筛选条件。")}
          isSelected={prefs.remember} onChange={(remember) => change({ remember })} />
      </SettingsCard>
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("打开收藏")} />
      <SettingsCard>
        {select("action", t("点击卡片"))}
        {select("tab", t("打开网页方式"), t("在前台打开时，浏览器会立即切换到新标签页。在后台打开时，你会留在当前页。"))}
      </SettingsCard>
    </section>
  </div>;
}
