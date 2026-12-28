import { ScrollArea } from "@/src/components/ui/ScrollArea";
import {
  AdjustIcon,
  ArchiveIcon,
  ArrowRightIcon,
  TagsIcon,
  BookIcon,
  DownloadIcon,
  FileIcon,
  FolderIcon,
  FolderPlusIcon,
  ImageIcon,
  LinkIcon,
  StarIcon,
} from "@/src/components/ui/icons";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import {
  SettingsCard,
  SettingsHeader,
  SettingsRow,
  SettingsSectionHeading,
} from "@/src/components/settings/SettingsPrimitives";
import { Badge } from "@/src/components/ui/Badge";
import { Button } from "@/src/components/ui/Button";
import { FilePickerButton } from "@/src/components/ui/FilePickerButton";
import { Dialog, FormDialogFooter, FormDialogHeader, Modal, ModalOverlay } from "@/src/components/ui/Modal";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { useToast } from "@/src/components/ui/Toast";
import { PreviewChanged } from "@/src/db/backup";
import { BackupFileError } from "@/src/db/backupArchive";
import { downloadBackup, inspectFile, mergeFile, previewBackup, type Preview } from "@/src/db/backupService";
import { libraryUsage } from "@/src/db/libraryUsage";
import { intervals, updateBackupStatus, type Interval } from "@/src/lib/backupPreferences";
import { formatUiDate } from "@/src/i18n/date";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { t, tf } from "@/src/i18n/ui";
import { useBackupReminder } from "./useBackupReminder";
import "./backup.css";

function capacity(bytes: number) {
  const unit = bytes < 1024 ? 0 : Math.min(3, Math.floor(Math.log(bytes) / Math.log(1024)));
  return Number((bytes / 1024 ** unit).toFixed(1)) + " " + ["B", "KB", "MB", "GB"][unit];
}

const categories = { covers: "封面图片", snapshots: "网页正文", digests: "内容简报", other: "其他数据" } as const;
const keys = Object.keys(categories) as (keyof typeof categories)[];
const frequencyLabels = { off: "关闭", weekly: "每周", fortnightly: "每两周", monthly: "每月" };

export function StorageBreakdown({ usage }: { usage: Awaited<ReturnType<typeof libraryUsage>> }) {
  const language = useAppLanguage();
  return (
    <SettingsCard className="storage-breakdown">
      <header>
        <div>
          <strong>{capacity(usage.total)}</strong> {t("估算占用")}
        </div>
        <span>{tf("共 {count} 条收藏", { count: usage.count.toLocaleString(language) })}</span>
      </header>
      <div className="storage-bar" aria-hidden="true">
        {keys.map((key) =>
          usage.sizes[key] ? <i key={key} data-storage={key} style={{ flexGrow: usage.sizes[key] }} /> : null,
        )}
      </div>
      <dl>
        {keys.map((key) => (
          <div key={key}>
            <dt>
              <i data-storage={key} />
              {t(categories[key], "storage")}
            </dt>
            <dd>{capacity(usage.sizes[key])}</dd>
          </div>
        ))}
      </dl>
    </SettingsCard>
  );
}

type RestoreRow = [label: string, count: number, icon: typeof StarIcon, addition?: boolean];

function Breakdown({ title, rows }: { title: string; rows: RestoreRow[] }) {
  const language = useAppLanguage();
  return (
    <section>
      <h3>{title}</h3>
      <dl>
        {rows.map(([label, value, Icon, addition]) => {
          const added = addition && value > 0;
          const count = value.toLocaleString(language);
          return (
            <div key={label} className={added ? "restore-added" : value === 0 ? "restore-zero" : undefined}>
              <dt>
                <Icon size={18} aria-hidden="true" />
                {t(label, "storage")}
              </dt>
              <dd>{added ? <Badge size="sm">+{count}</Badge> : count}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function RestoreDialog({
  preview,
  busy,
  error,
  close,
  confirm,
}: {
  preview: Preview;
  busy: boolean;
  error: string;
  close: () => void;
  confirm: () => void;
}) {
  const {
    data: { backup },
    plan,
    unchanged,
  } = preview;
  const { covers } = preview;
  const extraRows: RestoreRow[] = [
    ["新增标签", plan.tags, TagsIcon, true],
    ["新增简报", plan.digests, BookIcon, true],
    ["新增快捷视图", plan.views, AdjustIcon, true],
  ];
  return (
    <ModalOverlay
      className="detail-overlay restore-overlay"
      isOpen
      isDismissable={!busy}
      isKeyboardDismissDisabled={busy}
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <Modal className="form-modal restore-modal">
        <Dialog className="form-dialog">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (!unchanged && !busy) confirm();
            }}
          >
            <FormDialogHeader
              icon="archive"
              title={t("恢复备份")}
              description={t("保留已有收藏和你的修改。")}
              closeLabel={t("关闭")}
              onClose={close}
              isDisabled={busy}
            />
            <ScrollArea orientation="vertical" viewportProps={{ className: "form-dialog-body restore-body" }}>
              <div className="restore-file">
                <ArchiveIcon size={28} aria-hidden="true" />
                <span>{preview.name}</span>
                <p>
                  {formatUiDate(backup.exportedAt, true)} · {capacity(preview.size)}
                </p>
              </div>
              <Breakdown
                title={t("备份内容")}
                rows={[
                  ["收藏", backup.savedItems.length, StarIcon],
                  ["灵感集", backup.collections?.length ?? 0, FolderIcon],
                  ["标签", backup.tags.length, TagsIcon],
                  ["封面图片", covers, ImageIcon],
                  ["网页正文", backup.snapshots.length, FileIcon],
                  ["内容简报", backup.digests?.length ?? 0, BookIcon],
                ]}
              />
              <Breakdown
                title={t("恢复预览")}
                rows={[
                  ["新增收藏", plan.added, StarIcon, true],
                  ["跳过重复收藏", plan.skipped, ArrowRightIcon],
                  ["新增灵感集", plan.collections, FolderPlusIcon, true],
                  ["补充灵感集关联", plan.memberships, LinkIcon, true],
                  ...extraRows.filter(([, n]) => n > 0),
                ]}
              />
              {unchanged && <p role="status">{t("当前收藏库已包含这份备份的全部内容。")}</p>}
              {preview.importSettings && <p>{t("将应用备份中的普通偏好。")}</p>}
              {error && (
                <p className="form-error" role="alert">
                  {error}
                </p>
              )}
            </ScrollArea>
            <FormDialogFooter
              onCancel={close}
              isPending={busy}
              isSubmitDisabled={unchanged}
              submitLabel={busy ? t("正在恢复…") : t("确认恢复")}
            />
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}

export function BackupSettings() {
  const { showToast } = useToast();
  const { state, remind, dismiss } = useBackupReminder(true);
  const last = state?.status.last;
  const since = state?.status.captured ?? last;
  const usage = useLiveQuery(() => libraryUsage(since), [since]);
  const picker = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState<"export" | "check" | "restore">();
  const [backupError, setBackupError] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    if (preview || busy || !restoreFocus.current) return;
    const frame = requestAnimationFrame(() => {
      picker.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [preview, busy]);

  function begin(action: NonNullable<typeof busy>) {
    setBackupError("");
    setBusy(action);
    setError("");
    setResult("");
  }
  async function download() {
    begin("export");
    try {
      await downloadBackup();
      dismiss();
      setResult(t("已发起下载，请确认备份文件已保存。"));
    } catch (cause) {
      setBackupError(t(cause instanceof BackupFileError ? cause.message : "无法生成备份，请检查可用空间后重试。"));
    } finally {
      setBusy(undefined);
    }
  }
  async function select(file: File) {
    restoreFocus.current = true;
    begin("check");
    try {
      setPreview(await inspectFile(file));
    } catch (cause) {
      setError(t(cause instanceof BackupFileError ? cause.message : "无法读取备份文件。"));
    } finally {
      setBusy(undefined);
    }
  }
  async function restore() {
    if (!preview || busy || preview.unchanged) return;
    begin("restore");
    try {
      const { preferencesFailed, ...outcome } = await mergeFile(preview);
      setPreview(undefined);
      if (preferencesFailed) {
        showToast(t("收藏库已合并，偏好设置未能恢复。请检查本机设置。"), { tone: "warning" });
        return;
      }
      showToast(
        outcome.added || outcome.collections
          ? tf("已恢复 {added} 条收藏，新增 {collections} 个灵感集。", outcome)
          : t("备份已合并。"),
        { tone: "success" },
      );
    } catch (cause) {
      if (cause instanceof PreviewChanged) {
        const fresh = await previewBackup(preview.data).catch(() => undefined);
        if (fresh) setPreview({ ...preview, ...fresh });
        else setPreview(undefined);
        setError(t("收藏库或设置已变化，请重新核对恢复预览。"));
      } else setError(t("恢复失败，原有数据已保留。请重试。"));
    } finally {
      setBusy(undefined);
    }
  }
  async function changeInterval(interval: Interval) {
    setBackupError("");
    try {
      await updateBackupStatus({ started: Date.now() }, interval);
      dismiss();
    } catch {
      setBackupError(t("无法保存备份提醒，请重试。"));
    }
  }
  const message =
    last && usage
      ? tf("上次发起备份于 {date}，此后新增 {count} 条收藏。", { date: formatUiDate(last, true), count: usage.added })
      : t("尚未发起备份。");
  return (
    <div className="settings-form">
      <SettingsHeader title={t("数据备份")} />
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("存储空间")} />
        {usage ? <StorageBreakdown usage={usage} /> : <p role="status">{t("正在读取…")}</p>}
      </section>
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("备份")} description={t("收藏保存在当前浏览器中。更换设备前，记得下载备份。")} />
        <SettingsCard className="backup-settings-card">
          <SettingsRow
            title={t("完整备份")}
            description={message + (remind ? " " + t("收藏库有变化，建议备份。") : "")}
            control={
              <Button variant="muted" raisedVariant="raisedContrast" size="sm" isDisabled={!!busy} onPress={() => void download()}>
                <DownloadIcon size={18} aria-hidden="true" />
                {busy === "export" ? t("正在生成备份…") : t("下载备份")}
              </Button>
            }
          />
          <SettingsRow
            title={t("备份提醒")}
            description={t("仅在收藏库有变化时提醒。")}
            control={
              state ? (
                <SelectMenu<Interval>
                  label={t("备份提醒")}
                  value={state.interval}
                  onChange={(value) => void changeInterval(value)}
                  options={intervals.map((value) => ({
                    value,
                    label: value === "off" ? t("关闭", "digest-frequency") : t(frequencyLabels[value]),
                  }))}
                />
              ) : (
                <span>{t("正在读取…")}</span>
              )
            }
          />
        </SettingsCard>
        <p className="backup-note">{t("ZIP 文件包含私人收藏和网页正文，请妥善保管。")}</p>
        {backupError && (
          <p className="form-error" role="alert">
            {backupError}
          </p>
        )}
        {result && (
          <p className="form-success" role="status">
            {result}
          </p>
        )}
      </section>
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("恢复")} />
        <SettingsCard className="backup-settings-card">
          <SettingsRow
            title={t("从备份恢复")}
            description={t("支持 ZIP 和旧版 JSON。确认前可预览合并结果。")}
            control={
              <FilePickerButton
                ref={picker}
                variant="muted" size="sm"
                isDisabled={!!busy}
                accept=".zip,.json,application/zip,application/json"
                onSelect={(file) => void select(file)}
              >
                <FolderIcon size={18} aria-hidden="true" />
                {busy === "check" ? t("正在校验…") : t("选择备份文件")}
              </FilePickerButton>
            }
          />
        </SettingsCard>
        {!preview && error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>
      {preview && (
        <RestoreDialog
          preview={preview}
          error={error}
          busy={!!busy}
          close={() => {
            setPreview(undefined);
            setError("");
          }}
          confirm={() => void restore()}
        />
      )}
    </div>
  );
}
