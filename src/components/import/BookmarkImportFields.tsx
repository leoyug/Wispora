import { Field } from "@/src/components/ui/Field";
import { FormCheckbox } from "@/src/components/ui/FormCheckbox";
import { Switch } from "@/src/components/ui/Switch";
import { SettingsCard, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { t } from "@/src/i18n/ui";

export function BookmarkImportFields({ value, onChange, enrichMetadata, onEnrichChange, variant = "dialog" }: { value: string; onChange: (value: string) => void; enrichMetadata: boolean; onEnrichChange: (value: boolean) => void; variant?: "settings" | "dialog" }) {
  const input = <Field className="batch-url-field" label={t("书签 HTML 内容")} hideLabel={variant === "settings"} value={value} onChange={onChange} placeholder={t("粘贴浏览器导出的书签 HTML 内容")} multiline rows={8} autoFocus />;
  const Option = variant === "settings" ? Switch : FormCheckbox;
  const enrich = <Option className={variant === "settings" ? "settings-option-switch" : undefined} label={t("自动补全网站信息和封面")} description={t("浏览器会一次请求访问这批网站的权限。仅读取标题、描述、网站图标和公开封面，完成后即撤销临时权限。")} isSelected={enrichMetadata} onChange={onEnrichChange} />;
  if (variant === "settings") return <><section className="settings-form-section"><SettingsSectionHeading title={t("书签 HTML 源码")} description={t("书签将保存为“网站”，重复链接会自动跳过。")} />{input}</section><section className="settings-form-section"><SettingsSectionHeading title={t("导入选项")} /><SettingsCard className="settings-option-card">{enrich}</SettingsCard></section></>;
  return <>{input}<p className="form-help">{t("书签会作为“网站”保存，已存在的规范化链接会自动跳过。")}</p>{enrich}</>;
}
