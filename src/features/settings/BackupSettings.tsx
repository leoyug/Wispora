import { prefersReducedMotion } from "@/src/lib/reducedMotion";
import { Switch } from "@/src/components/ui/Switch";
import { cacheSize, clearImageCache, updateCachePolicy } from "@/src/db/imageService";
import { readCachePolicy, limits, type CachePolicy } from "@/src/lib/cachePreferences";
import { ScrollArea } from "@/src/components/ui/ScrollArea";
import {
  AdjustIcon,
  ArchiveIcon,
  ArrowRightIcon,
  TagsIcon,
  BookIcon,
  DownloadIcon,
  FileIcon,
  FileArchiveIcon,
  FolderIcon,
  FolderPlusIcon,
  ImageIcon,
  LinkIcon,
  LockIcon,
  StarIcon,
} from "@/src/components/ui/icons";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useRef, useState } from "react";
import {
  SettingsCard,
  SettingsGroup,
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
import { capacity, LocalFileSettings, revealInSettings } from "./LocalFileSettings";
import { protectedBackup } from "@/src/db/backupVolumes";
import { BackupScopeRow, useBackupScope, scopeLabels } from "./BackupScopeRow";
import { backupFileInfo } from "@/src/db/backupService";
import { PasswordField } from "@/src/components/ui/Field";
import { backupSizes, scopeEstimate, libraryUsage, watchUsage } from "@/src/db/libraryUsage";
import { readPreferences, intervals, updateBackupStatus, type Interval } from "@/src/lib/backupPreferences";
import { formatUiDate } from "@/src/i18n/date";
import { useAppLanguage } from "@/src/i18n/useLanguage";
import { t, tf } from "@/src/i18n/ui";
import { useBackupReminder } from "./useBackupReminder";
import "./backup.css";

function CacheSettings() {
  const [policy, setPolicy] = useState<CachePolicy>();
  const [busy, setBusy] = useState(false);
  const bytes = useLiveQuery(cacheSize, []);
  const { showToast } = useToast();
  useEffect(() => {
    void readCachePolicy().then(setPolicy);
  }, []);
  async function change(next?: CachePolicy) {
    setBusy(true);
    try {
      if (next) {
        await updateCachePolicy(next);
        setPolicy(next);
      } else {
        await clearImageCache();
        showToast(t("已清理图片缓存"));
      }
    } catch {
      setPolicy(await readCachePolicy());
      showToast(t("未能更新图片缓存，请重试。"), { tone: "danger" });
    } finally {
      setBusy(false);
    }
  }
  const labels = { "200": "200 MB", "500": "500 MB", "1024": "1 GB", "2048": "2 GB", unlimited: t("不限") };
  return (
    <section className="settings-form-section">
      <SettingsSectionHeading title={t("缓存管理", "settingsSection")} />
      <SettingsCard className="backup-settings-card">
        <SettingsGroup
          label={t("自动管理缓存")}
          parent={
            <Switch
              className="settings-option-switch"
              label={t("自动管理缓存")}
              description={t("超过上限时，优先清理最久未查看的预览图。")}
              isDisabled={busy || !policy}
              isSelected={policy?.automatic ?? true}
              onChange={(automatic) => policy && void change({ ...policy, automatic })}
            />
          }
        >
          {policy?.automatic && (
            <SettingsRow
              title={t("缓存上限")}
              control={
                <SelectMenu<CachePolicy["limit"]>
                  label={t("缓存上限")}
                  value={policy?.limit ?? "500"}
                  isDisabled={busy || !policy?.automatic}
                  options={limits.map((value) => ({ value, label: labels[value] }))}
                  onChange={(limit) => policy && void change({ ...policy, limit })}
                />
              }
            />
          )}
        </SettingsGroup>
        <SettingsRow
          title={tf("已缓存 {size}", { size: bytes === undefined ? "—" : capacity(bytes) })}
          description={t("预览图会在下次查看时重新生成。原图、正文和笔记都会保留。")}
          control={
            <Button
              variant="muted"
              raisedVariant="raisedContrast"
              size="sm"
              isDisabled={busy || !bytes}
              onPress={() => void change()}
            >
              {t("清理缓存")}
            </Button>
          }
        />
      </SettingsCard>
    </section>
  );
}

const categories = {
  covers: "封面图片",
  shots: "网页截图",
  snapshots: "网页正文",
  other: "其他数据",
  digests: "内容简报",
  issueImages: "简报图片",
  cache: "图片缓存",
} as const;
const keys = Object.keys(categories) as (keyof typeof categories)[];
const frequencyLabels = { off: "关闭", weekly: "每周", fortnightly: "每两周", monthly: "每月" };

export function StorageBreakdown({ usage }: { usage?: Awaited<ReturnType<typeof libraryUsage>> }) {
  const language = useAppLanguage();
  const sizes = usage?.sizes;
  const segments = sizes
    ? {
        covers: sizes.covers + sizes.shots,
        snapshots: sizes.snapshots,
        digests: sizes.digests + sizes.issueImages,
        other: sizes.other + sizes.cache,
      }
    : {};
  return (
    <SettingsCard className="storage-breakdown">
      <header>
        <div>
          <strong>{usage ? capacity(usage.total) : "—"}</strong> {t("估算占用")}
        </div>
        <span role="status">
          {usage ? tf("共 {count} 条收藏", { count: usage.count.toLocaleString(language) }) : t("正在读取…")}
        </span>
      </header>
      <div className="storage-bar" aria-hidden="true">
        {Object.entries(segments).map(([key, size]) => {
          return size ? <i key={key} data-storage={key} style={{ flexGrow: size }} /> : null;
        })}
      </div>
      <dl>
        {keys.map((key) => (
          <div key={key}>
            <dt>
              <i data-storage={key} />
              {t(categories[key], "storage")}
            </dt>
            <dd>{sizes ? capacity(sizes[key]) : "—"}</dd>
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

function RestorePreview({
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
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    // Unlocking replaces the focused password field inside the same dialog.
    form.current?.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
  }, []);
  const scope = preview.data.scope;
  const excluded = scope
    ? (Object.keys(scope) as (keyof typeof scope)[]).filter((key) => !scope[key]).map((key) => t(scopeLabels[key]))
    : [];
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
    <form
      ref={form}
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
            {preview.fileCount > 1 && " · " + tf("共 {count} 卷", { count: preview.fileCount })}
          </p>
        </div>
        {scope && (
          <p className="backup-note">
            {excluded.length
              ? tf("未备份：{items}。恢复时保留本地已有数据。", { items: excluded.join(t("、")) })
              : t("完整备份")}
          </p>
        )}
        <Breakdown
          title={t("备份内容")}
          rows={[
            ["收藏", backup.savedItems.length, StarIcon],
            ["灵感集", backup.collections?.length ?? 0, FolderIcon],
            ["标签", backup.tags.length, TagsIcon],
            ["图片和截图", covers, ImageIcon],
            [
              "标签页组",
              new Set(backup.collectionMemberships?.flatMap((m) => (m.tab?.group ? [m.tab.group.key] : []))).size,
              FolderIcon,
            ],
            ["普通偏好", Object.keys(preview.data.preferences ?? {}).length, AdjustIcon],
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
  );
}

function useStorageUsage(since?: number) {
  const [usage, updateUsage] = useState<Awaited<ReturnType<typeof libraryUsage>>>();
  const [revision, recount] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  useEffect(() => {
    setStatus("loading");
    return watchUsage(
      since ?? 0,
      (result) => {
        updateUsage(result);
        setStatus("ready");
      },
      () => setStatus("failed"),
      revision > 0,
    );
  }, [since, revision]);
  return { usage, status, revision, recount };
}

export function DataSettings() {
  const manageTrigger = useRef<HTMLButtonElement>(null);
  const manager = useRef<HTMLDivElement>(null);
  const { usage, status, revision, recount } = useStorageUsage();
  const [quota, setQuota] = useState<StorageEstimate>();
  useEffect(() => {
    let active = true;
    void navigator.storage
      ?.estimate()
      .then((value) => {
        if (active) setQuota(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [usage?.total, revision]);
  return (
    <div className="settings-form">
      <SettingsHeader title={t("数据管理", "settingsNav")} />
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("存储空间", "settingsSection")} />
        {status === "failed" ? <p role="alert">{t("无法读取容量")}</p> : <StorageBreakdown usage={usage} />}
        <div className="file-actions storage-controls">
          <Button variant="ghost" size="sm" isDisabled={status === "loading"} onPress={() => recount((n) => n + 1)}>
            {t(status === "loading" && usage ? "正在读取…" : "重新计算")}
          </Button>
          <Button
            variant="muted"
            raisedVariant="raisedContrast"
            size="sm"
            ref={manageTrigger}
            onPress={() => {
              const input = manager.current?.querySelector("input");
              input?.focus({ preventScroll: true });
              revealInSettings(manager.current);
            }}
          >
            {t("管理图片")}
          </Button>
        </div>
        {quota?.quota != null &&
          quota.usage != null &&
          quota.quota - quota.usage < Math.max(50 * 1024 ** 2, quota.quota * 0.1) && (
            <p role="alert">{t("可用空间不足，请先清理缓存。")}</p>
          )}
        {usage && usage.large > 0 && (
          <p className="backup-note">{tf("{count} 张图片达到 10 MB", { count: usage.large })}</p>
        )}
      </section>
      <CacheSettings />
      <div ref={manager}>
        <LocalFileSettings
          toTop={() => {
            manager.current
              ?.closest(".main-content")
              ?.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "instant" : "smooth" });
            manageTrigger.current?.focus({ preventScroll: true });
          }}
        />
      </div>
    </div>
  );
}

export function BackupSettings() {
  const { showToast } = useToast();
  const { state, remind, dismiss } = useBackupReminder(true);
  const last = state?.status.last;
  const since = state?.status.captured ?? last;
  const { usage, status } = useStorageUsage(since);
  const [preferenceBytes, setPreferenceBytes] = useState(0);
  useEffect(() => {
    let active = true;
    void readPreferences()
      .then((values) => {
        if (active) setPreferenceBytes(new Blob([JSON.stringify(values)]).size);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [state?.interval]);
  const scopeState = useBackupScope();
  const { scope } = scopeState;
  const sizes = usage ? backupSizes(usage, scope, preferenceBytes) : undefined;
  const estimate = usage ? scopeEstimate(usage, scope, preferenceBytes) : undefined;
  const [attempted, setAttempted] = useState(false);
  const unlockForm = useRef<HTMLFormElement>(null);
  const [protect, setProtect] = useState(false);
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [unlock, setUnlock] = useState("");
  const [locked, setLocked] = useState<File[]>();
  const mismatch = protect && attempted && (!password.trim() || password !== repeat);
  const info = locked && backupFileInfo(locked);
  const picker = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState<"export" | "check" | "restore">();
  const [backupError, setBackupError] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState("");

  useEffect(() => {
    if (busy) return;
    if (locked) {
      const input = unlockForm.current?.querySelector("input");
      input?.focus();
      if (error) input?.select();
      return;
    }
    if (preview || !restoreFocus.current) return;
    const frame = requestAnimationFrame(() => {
      picker.current?.focus({ preventScroll: true });
      restoreFocus.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [preview, busy, locked]);

  function closeRestore() {
    if (busy) return;
    restoreFocus.current = true;
    setLocked(undefined);
    setUnlock("");
    setPreview(undefined);
    setError("");
  }

  function begin(action: NonNullable<typeof busy>) {
    setBackupError("");
    setBusy(action);
    setError("");
    setResult("");
  }
  async function download() {
    if (protect && (!password.trim() || password !== repeat)) {
      setAttempted(true);
      return;
    }
    begin("export");
    try {
      await downloadBackup(scope, protect ? password : "");
      setAttempted(false);
      setPassword("");
      setRepeat("");
      if (Object.values(scope).every(Boolean)) dismiss();
      setResult(t("已发起下载，请确认备份文件已保存。"));
    } catch (cause) {
      setBackupError(t(cause instanceof BackupFileError ? cause.message : "无法生成备份，请检查可用空间后重试。"));
    } finally {
      setBusy(undefined);
    }
  }
  async function select(files: File[], key?: string) {
    restoreFocus.current = true;
    begin("check");
    try {
      if (key === undefined) {
        setUnlock("");
        setLocked(undefined);
        if (files[0] && (await protectedBackup(files[0]))) {
          restoreFocus.current = false;
          setLocked(files);
          return;
        }
      }
      setPreview(await inspectFile(files, key));
      setLocked(undefined);
      setUnlock("");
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
      <SettingsHeader title={t("数据备份", "settingsNav")} />

      <section className="settings-form-section">
        <SettingsSectionHeading
          title={t("备份", "settingsSection")}
          description={t("收藏仅保存在当前浏览器中。换设备、卸载扩展或清除浏览器数据前，请先备份。")}
        />
        <SettingsCard className="backup-settings-card">
          <BackupScopeRow {...scopeState} sizes={sizes} busy={!!busy} />
          <SettingsGroup
            label={t("密码保护")}
            parent={
              <Switch
                className="settings-option-switch"
                label={t("密码保护")}
                description={
                  protect ? t("忘记密码将无法恢复。备份不含密码或服务密钥。") : t("为备份文件设置密码，保护收藏内容。")
                }
                isDisabled={!!busy}
                isSelected={protect}
                onChange={(v) => {
                  setProtect(v);
                  setAttempted(false);
                  setPassword("");
                  setRepeat("");
                }}
              />
            }
          >
            {protect && (
              <div className="backup-passwords">
                <PasswordField
                  label={t("备份密码")}
                  autoComplete="new-password"
                  value={password}
                  onChange={setPassword}
                  isDisabled={!!busy}
                />
                <div>
                  <PasswordField
                    label={t("确认密码")}
                    autoComplete="new-password"
                    value={repeat}
                    onChange={setRepeat}
                    isDisabled={!!busy}
                    isInvalid={mismatch}
                    aria-describedby={mismatch ? "backup-password-error" : undefined}
                  />
                  {mismatch && (
                    <p id="backup-password-error" className="form-error" role="alert">
                      {t("请两次输入相同的非空密码。")}
                    </p>
                  )}
                </div>
              </div>
            )}
          </SettingsGroup>
          <SettingsRow
            title={t("预计大小")}
            description={
              <span aria-live="polite">
                {status === "failed"
                  ? t("无法读取容量")
                  : estimate === undefined
                    ? t("正在读取…")
                    : tf("压缩前约 {size}，实际文件大小可能不同。", { size: capacity(estimate) })}
              </span>
            }
            control={
              <Button
                variant="muted"
                raisedVariant="raisedContrast"
                size="sm"
                isDisabled={!!busy}
                onPress={() => void download()}
              >
                {protect ? <LockIcon size={18} aria-hidden="true" /> : <DownloadIcon size={18} aria-hidden="true" />}
                {busy === "export" ? t("正在生成备份…") : t("下载备份")}
              </Button>
            }
          />
        </SettingsCard>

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
            description={t("选择一个备份文件即可预览。恢复旧分卷备份时，请一次选齐所有分卷。")}
            control={
              <FilePickerButton
                ref={picker}
                variant="muted"
                size="sm"
                isDisabled={!!busy}
                multiple
                accept=".wsp,.zip,.json,application/zip,application/json"
                onSelect={(_, files) => void select(files)}
              >
                <FileArchiveIcon size={18} aria-hidden="true" />
                {busy === "check" ? t("正在校验…") : t("选择备份文件")}
              </FilePickerButton>
            }
          />
        </SettingsCard>
        {!preview && !locked && error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
      </section>
      <section className="settings-form-section">
        <SettingsSectionHeading title={t("备份提醒")} />
        <SettingsCard className="backup-settings-card">
          <SettingsRow
            title={t("提醒频率")}
            description={t(remind ? "收藏库有变化，建议备份。" : "仅在收藏库有变化时提醒。")}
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
          <SettingsRow title={t("上次完整备份")} description={message} />
        </SettingsCard>
      </section>
      {(locked || preview) && (
        <ModalOverlay
          className="detail-overlay restore-overlay"
          isOpen
          isDismissable={!busy}
          isKeyboardDismissDisabled={!!busy}
          onOpenChange={(open) => {
            if (!open) closeRestore();
          }}
        >
          <Modal className="form-modal restore-modal">
            <Dialog className="form-dialog" aria-label={t(preview ? "恢复备份" : "解锁备份")}>
              {preview ? (
                <RestorePreview
                  preview={preview}
                  error={error}
                  busy={!!busy}
                  close={closeRestore}
                  confirm={() => void restore()}
                />
              ) : (
                locked &&
                info && (
                  <form
                    ref={unlockForm}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!busy && unlock) void select(locked, unlock);
                    }}
                  >
                    <FormDialogHeader
                      icon="lock"
                      title={t("解锁备份")}
                      description={t("输入创建备份时设置的密码。")}
                      closeLabel={t("关闭")}
                      onClose={closeRestore}
                      isDisabled={!!busy}
                    />
                    <div className="form-dialog-body restore-body">
                      <div className="restore-file">
                        <FileArchiveIcon size={28} aria-hidden="true" />
                        <span>{info.name}</span>
                        <p>
                          {capacity(info.size)}
                          {info.fileCount > 1 && " · " + tf("共 {count} 卷", { count: info.fileCount })}
                        </p>
                      </div>
                      <div>
                        <PasswordField
                          autoFocus
                          label={t("备份密码")}
                          autoComplete="off"
                          value={unlock}
                          isDisabled={!!busy}
                          isInvalid={!!error}
                          aria-describedby={error ? "backup-unlock-error" : undefined}
                          onChange={(value) => {
                            setUnlock(value);
                            setError("");
                          }}
                        />
                        {error && (
                          <p className="form-error" id="backup-unlock-error" role="alert">
                            {error}
                          </p>
                        )}
                      </div>
                    </div>
                    <FormDialogFooter
                      onCancel={closeRestore}
                      isPending={!!busy}
                      isSubmitDisabled={!unlock}
                      submitLabel={t(busy ? "正在校验…" : "解锁并预览")}
                    />
                  </form>
                )
              )}
            </Dialog>
          </Modal>
        </ModalOverlay>
      )}
    </div>
  );
}
