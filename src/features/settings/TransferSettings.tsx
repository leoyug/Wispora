import { useState } from "react";
import type { LibraryItem } from "@/src/domain/inspiration";
import { SettingsHeader, SettingsCard, SettingsRow, SettingsSectionHeading } from "@/src/components/settings/SettingsPrimitives";
import { DownloadIcon, ImportIcon } from "@/src/components/ui/icons";
import { Button } from "@/src/components/ui/Button";
import { Field } from "@/src/components/ui/Field";
import { FilePickerButton } from "@/src/components/ui/FilePickerButton";
import { Switch } from "@/src/components/ui/Switch";
import { useToast } from "@/src/components/ui/Toast";
import { inspirationRepository } from "@/src/db/repository";
import { downloadBookmarks, parseBookmarks, type BookmarkFormat } from "@/src/features/import/bookmarkFiles";
import { importBookmarkRecords } from "@/src/features/import/importSavedUrls";
import { t, tf } from "@/src/i18n/ui";

export function TransferSettings({ items }: { items: LibraryItem[] }) {
  const { showToast, showUndoToast } = useToast();
  const [preview, setPreview] = useState<ReturnType<typeof parseBookmarks> & { name: string }>();
  const [value, setValue] = useState("");
  const [enrich, setEnrich] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const active = items.filter(item => !item.archivedAt);

  function reset() {
    setPreview(undefined);
    setError("");
    setStatus("");
    setValue("");
    setEnrich(false);
  }

  function inspect(text: string, format: BookmarkFormat, name: string) {
    setError("");
    setPreview(undefined);
    try {
      const parsed = parseBookmarks(text, format);
      if (!parsed.records.length) setError(t("没有找到有效的 HTTP 或 HTTPS 链接。"));
      else setPreview({ ...parsed, name });
    } catch {
      setError(t("请检查 CSV 格式，首行需包含 URL 或网址列。"));
    }
  }

  async function select(file: File, format: BookmarkFormat) {
    reset();
    setBusy(true);
    try { inspect(await file.text(), format, file.name); }
    catch { setError(t("无法读取文件，请重新选择。")); }
    finally { setBusy(false); }
  }

  async function submit() {
    if (!preview || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await importBookmarkRecords(preview.records, enrich);
      reset();
      const { skipped } = result;
      const { invalid } = preview;
      if (skipped && invalid) {
        setStatus(tf("已跳过 {skipped} 条重复链接和 {invalid} 条无效记录。", { skipped, invalid }));
      } else if (skipped && result.added) {
        setStatus(tf("已跳过 {skipped} 条重复链接。", { skipped }));
      } else if (invalid) {
        setStatus(tf("已跳过 {invalid} 条无效记录。", { invalid }));
      }
      if (!result.added) {
        showToast(invalid ? t("没有新增收藏") : t("收藏项均已存在，无需重复导入"), { tone: "info" });
        return;
      }
      showUndoToast(tf("已添加 {count} 个收藏项", { count: result.added }), {
        onUndo: async () => {
          try {
            await inspirationRepository.deleteSavedItems(result.addedItems.map(item => item.id));
            setStatus("");
            showToast(t("已撤回批量添加"), { tone: "success" });
          } catch { showToast(t("撤回添加失败，请稍后重试"), { tone: "danger" }); }
        },
      });
    } catch { setError(t("导入未能写入本地收藏库，请重试。")); }
    finally { setBusy(false); }
  }

  const html = t("HTML 书签");
  const csv = t("CSV 表格");
  const formats = ["html", "csv"] as const;
  return <div className="settings-form transfer-settings">
    <SettingsHeader title={t("导入与导出", "settingsNav")} />
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("导入收藏")} description={t("同一类型下的重复链接会自动跳过，已有收藏保持不变。")} />
      <SettingsCard>
        {formats.map(format => <SettingsRow key={format} title={format === "html" ? html : csv}
          description={format === "html" ? t("导入浏览器书签的标题和网址，保存为网站。") : t("使用 UTF-8 编码，首行需包含 URL 或网址列。")}
          control={<FilePickerButton variant="muted" size="sm" aria-label={format === "html" ? t("选择 HTML 文件") : t("选择 CSV 文件")} isDisabled={busy} accept={format === "html" ? ".html,.htm" : ".csv"}
            onSelect={file => void select(file, format)}><ImportIcon size={18} focusable="false" aria-hidden="true" />{t("选择文件")}</FilePickerButton>} />)}
        <SettingsRow title={t("书签 HTML 源码")}>
          <div className="transfer-source">
            <Field label={t("书签 HTML 内容")} hideLabel isDisabled={busy} value={value}
              onChange={text => { setValue(text); setStatus(""); setPreview(undefined); setError(""); }}
              placeholder={t("粘贴浏览器导出的书签 HTML 内容")} multiline rows={5} />
            <Button variant="muted" size="sm" isDisabled={busy || !value.trim()} onPress={() => inspect(value, "html", html)}>{t("检查链接")}</Button>
          </div>
        </SettingsRow>
      </SettingsCard>
      {preview && <SettingsCard>
        <SettingsRow title={preview.name} description={tf("已识别 {count} 条链接，{invalid} 条无效。", { count: preview.records.length, invalid: preview.invalid })}
          control={<Button variant="primary" raisedVariant="raisedContrast" isDisabled={busy} onPress={() => void submit()}>{busy ? t("正在导入…") : t("开始导入")}</Button>} />
        <Switch className="settings-option-switch" label={t("自动补全网站信息和封面")}
          description={t("浏览器会一次请求访问这批网站的权限。仅读取标题、描述、网站图标和公开封面，完成后即撤销临时权限。")}
          isSelected={enrich} onChange={setEnrich} isDisabled={busy} />
      </SettingsCard>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {status && <p className="import-summary" role="status">{status}</p>}
    </section>
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("导出收藏")} description={tf("共 {count} 条收藏，不含已归档的内容。", { count: active.length })} />
      <SettingsCard>
        {formats.map(format => <SettingsRow key={format} title={format === "html" ? html : csv}
          description={format === "html" ? t("保留标题和网址，可导入浏览器。") : t("包含网址、标题、类型、描述、标签和星标。")}
          control={<Button variant="muted" size="sm" aria-label={format === "html" ? t("导出 HTML 文件") : t("导出 CSV 文件")} isDisabled={!active.length || busy} onPress={() => {
            try {
              downloadBookmarks(active, format);
              showToast(t("已开始导出收藏"), { tone: "success" });
            }
            catch { showToast(t("导出失败，请重试。"), { tone: "danger" }); }
          }}><DownloadIcon size={18} focusable="false" aria-hidden="true" />{t("导出文件")}</Button>} />)}
      </SettingsCard>
    </section>
  </div>;
}
