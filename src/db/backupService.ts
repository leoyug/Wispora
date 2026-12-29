import { readLibrary, restoreBackup, PreviewChanged } from "./backup";
import {
  BackupFileError,
  backupFilename,
  createArchive,
  damaged,
  openArchive,
  type ImportedLibrary,
} from "./backupArchive";
import { backupFile, joinArchive } from "./backupVolumes";
import { librarySignature } from "./libraryUsage";
import {
  applyPreferences,
  canRestorePreferences,
  readPreferences,
  updateBackupStatus,
} from "@/src/lib/backupPreferences";

export const fullScope = { images: true, text: true, digests: true, preferences: true, collections: true };
export type Scope = import("./backupArchive").BackupScope;
export function applyScope(library: Awaited<ReturnType<typeof readLibrary>>, scope: Scope) {
  if (!scope.collections) {
    library.collections = [];
    library.collectionMemberships = [];
  }
  if (!scope.digests) library.digests = [];
  if (!scope.text) {
    library.snapshots = [];
    library.tasks = library.tasks.filter((task) => task.type !== "capture");
    for (const item of library.savedItems) {
      delete item.snapshotId;
      item.snapshotStatus = "partial";
    }
  }
  if (!scope.images) {
    for (const item of library.savedItems) delete item.pageShot;
    for (const digest of library.digests) delete digest.generatedCover;
    for (const item of [...library.savedItems, ...library.digests.flatMap((d) => [...d.entries, ...d.retrospective])]) {
      const { background, foreground, label, motif } = item.cover;
      item.cover = { background, foreground, label, motif };
      delete item.siteIcon;
    }
  }
  return library;
}
export async function downloadBackup(scope = fullScope, password = "") {
  const library = applyScope(await readLibrary(undefined, false, scope), scope);
  const complete = Object.values(scope).every(Boolean);
  const signature = complete ? await librarySignature(library) : undefined;
  const archive = await createArchive(library, scope.preferences ? await readPreferences() : {}, true, scope);
  const file = await backupFile(archive, password);
  const name = backupFilename(new Date());
  downloadFile(file, password ? name.replace(/\.zip$/, ".wsp") : name);
  if (complete)
    await updateBackupStatus({ last: Date.now(), captured: library.exportedAt, signature }).catch(() => {
      throw new BackupFileError("已发起下载，但未能更新备份时间。");
    });
}
function downloadFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  try {
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
}

export async function previewBackup(data: ImportedLibrary) {
  const { backup, preferences } = data;
  const plan = await restoreBackup(backup, undefined, "preview");
  const importSettings = await canRestorePreferences(preferences);
  const changes = plan.added + plan.memberships + plan.collections + plan.tags + plan.views + plan.digests;
  // Count references even when the ZIP stores identical images only once.
  let covers = backup.savedItems.reduce((count, row) => count + Number(!!row.cover.blob) + Number(!!row.pageShot), 0);
  for (const digest of backup.digests ?? []) {
    if (digest.generatedCover) covers++;
    for (const entry of [...digest.entries, ...digest.retrospective]) {
      if (entry.cover.blob) covers++;
    }
  }
  return { data, plan, covers, importSettings, unchanged: !changes && !importSettings };
}

export function backupFileInfo(files: File[]) {
  const first = files[0]!.name;
  const name = files.length > 1 ? first.replace(/-\d+-of-\d+\.wsp$/i, "") : first;
  return { name, fileCount: files.length, size: files.reduce((sum, part) => sum + part.size, 0) };
}

export async function inspectFile(input: File | File[], password = "") {
  try {
    const files = Array.isArray(input) ? input : [input];
    const { file } = await joinArchive(files, password);
    const preview = await previewBackup(await openArchive(file, true));
    return { ...preview, ...backupFileInfo(files) };
  } catch (error) {
    if (error instanceof BackupFileError) throw error;
    throw new BackupFileError(damaged);
  }
}
export type Preview = Awaited<ReturnType<typeof inspectFile>>;

export async function mergeFile(preview: Preview) {
  const { data, plan, importSettings } = preview;
  const outcome = await restoreBackup(data.backup, undefined, plan, async () => {
    if ((await canRestorePreferences(data.preferences)) !== importSettings) throw new PreviewChanged();
  });
  // Extension storage cannot participate in the IndexedDB transaction.
  if (importSettings && data.preferences) {
    try {
      if (!(await canRestorePreferences(data.preferences))) return { ...outcome, preferencesFailed: true };
      await applyPreferences(data.preferences);
    } catch {
      return { ...outcome, preferencesFailed: true };
    }
  }
  return { ...outcome, preferencesFailed: false };
}
