import { useState } from "react";
import { SettingsGroup, SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { Checkbox, CheckboxField } from "@/src/components/ui/Checkbox";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { fullScope } from "@/src/db/backupService";
import { t } from "@/src/i18n/ui";
import { capacity } from "./LocalFileSettings";
import type { backupSizes } from "@/src/db/libraryUsage";
import "./backup.css";

export const scopeLabels = {
  base: "收藏信息和标签",
  collections: "灵感集、归属和标签页组",
  images: "原图、截图和网站图标",
  text: "网页正文",
  digests: "内容简报",
  preferences: "普通偏好",
};
type Mode = "full" | "info" | "custom";
const infoScope = { images: false, text: false, collections: true, digests: false, preferences: false };
export function useBackupScope(initial: Mode = "full") {
  const [mode, setMode] = useState(initial);
  const [custom, setScope] = useState(fullScope);
  return { mode, setMode, scope: mode === "custom" ? custom : mode === "full" ? fullScope : infoScope, setScope };
}
export function BackupScopeRow({
  mode,
  setMode,
  scope,
  setScope,
  sizes,
  busy = false,
}: ReturnType<typeof useBackupScope> & { busy?: boolean; sizes?: ReturnType<typeof backupSizes> }) {
  return (
    <SettingsGroup
      label={t("备份范围")}
      parent={
        <SettingsRow
          title={t("备份范围")}
          description={t(
            mode === "info"
              ? "包含收藏信息、标签、灵感集和分组，不含图片、正文、简报和偏好。"
              : mode === "full"
                ? "包含收藏信息、标签、灵感集、图片、网页正文、简报和普通偏好。"
                : "始终保留收藏信息和标签。未选内容不会导出，恢复时保留本地已有数据。",
          )}
          control={
            <SelectMenu<typeof mode>
              label={t("备份范围")}
              value={mode}
              options={[
                { value: "full", label: t("完整备份") },
                { value: "info", label: t("仅收藏信息") },
                { value: "custom", label: t("自选范围") },
              ]}
              isDisabled={!!busy}
              onChange={setMode}
            />
          }
        />
      }
    >
      {mode === "custom" && (
        <div className="backup-choices">
          {(["base", "collections", "images", "text", "digests", "preferences"] as const).map((key) => (
            <CheckboxField
              key={key}
              isDisabled={!!busy || key === "base"}
              isSelected={key === "base" || scope[key]}
              onChange={(v) => key !== "base" && setScope({ ...scope, [key]: v })}
            >
              <Checkbox>
                <span>{t(scopeLabels[key])}</span>
                <span className="backup-choice-size">{sizes ? capacity(sizes[key]) : "—"}</span>
              </Checkbox>
            </CheckboxField>
          ))}
        </div>
      )}
    </SettingsGroup>
  );
}
