import { InlineHelp } from "@/src/components/ui/InlineHelp";
import { t } from "@/src/i18n/ui";

export function ButtonStyleDescription() {
  return <>
    {t("设置主要操作按钮的外观。")}{" "}
    <InlineHelp label={t("查看影响范围")}>
      <strong>{t("哪些按钮会变？")}</strong>
      <ul>
        <li>{t("工作台的「＋」和收藏详情里的主按钮")}</li>
        <li>{t("快速收藏、保存和确认删除")}</li>
        <li>{t("导入数据和下载备份")}</li>
      </ul>
    </InlineHelp>
  </>;
}
