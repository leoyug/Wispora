import { readLibrary, restoreBackup, PreviewChanged } from "./backup";
import {
  BackupFileError,
  backupFilename,
  createArchive,
  damaged,
  openArchive,
  type ImportedLibrary,
} from "./backupArchive";
import { librarySignature } from "./libraryUsage";
import {
  applyPreferences,
  canRestorePreferences,
  readPreferences,
  updateBackupStatus,
} from "@/src/lib/backupPreferences";

export async function downloadBackup() {
  const library = await readLibrary();
  const signature = await librarySignature(library);
  const file = await createArchive(library, await readPreferences());
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = backupFilename(new Date());
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  // Use the snapshot boundary for the counter even if writing the ZIP took time.
  await updateBackupStatus({ last: Date.now(), captured: library.exportedAt, signature }).catch(() => {
    throw new BackupFileError("已发起下载，但未能更新备份时间。");
  });
}

export async function previewBackup(data: ImportedLibrary) {
  const { backup, preferences } = data;
  const plan = await restoreBackup(backup, undefined, "preview");
  const importSettings = await canRestorePreferences(preferences);
  const changes = plan.added + plan.memberships + plan.collections + plan.tags + plan.views + plan.digests;
  return { data, plan, importSettings, unchanged: !changes && !importSettings };
}

export async function inspectFile(file: File) {
  try {
    const preview = await previewBackup(await openArchive(file));
    return { ...preview, name: file.name, size: file.size };
  } catch (error) {
    if (error instanceof BackupFileError) throw error;
    throw new BackupFileError(damaged);
  }
}
export type Preview = Awaited<ReturnType<typeof inspectFile>>;

export async function mergeFile(preview: Preview) {
  const { data, plan, importSettings } = preview;
  return restoreBackup(data.backup, undefined, plan, async () => {
    if ((await canRestorePreferences(data.preferences)) !== importSettings) throw new PreviewChanged();
    if (importSettings && data.preferences) await applyPreferences(data.preferences);
  });
}
