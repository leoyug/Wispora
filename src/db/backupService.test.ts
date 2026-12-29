import { beforeEach, expect, it, vi } from "vitest";
import { PreviewChanged, restoreBackup } from "./backup";
import { mergeFile, previewBackup } from "./backupService";
import { applyPreferences, canRestorePreferences } from "@/src/lib/backupPreferences";

vi.mock("./backup", () => ({ restoreBackup: vi.fn(), PreviewChanged: class extends Error {} }));
vi.mock("./backupArchive", () => ({}));
vi.mock("@/src/lib/backupPreferences", () => ({
  applyPreferences: vi.fn(),
  canRestorePreferences: vi.fn(),
}));

const plan = { added: 1, skipped: 0, collections: 0, memberships: 0, tags: 0, views: 0, digests: 1 };
async function preview() {
  const entry = { cover: { blob: new Blob(["image"]) } };
  const backup = { savedItems: [], digests: [{ entries: [entry], retrospective: [entry] }] };
  const result = await previewBackup({
    backup: backup as unknown as Parameters<typeof restoreBackup>[0],
    preferences: { "wispora.backup.interval": "weekly" },
  });
  return { ...result, name: "test.zip", fileCount: 1, size: 1 };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(restoreBackup).mockResolvedValue(plan);
  vi.mocked(canRestorePreferences).mockResolvedValue(true);
});

it("counts digest-only covers including repeated retrospective references", async () => {
  expect((await preview()).covers).toBe(2);
});

it("leaves preferences untouched when commit fails after validation", async () => {
  const file = await preview();
  vi.mocked(restoreBackup).mockImplementationOnce(async (_, __, ___, validate) => {
    await validate?.();
    throw new Error("commit failed");
  });
  await expect(mergeFile(file)).rejects.toThrow("commit failed");
  expect(applyPreferences).not.toHaveBeenCalled();
});

it("reports a preference write failure separately from a committed merge", async () => {
  vi.mocked(applyPreferences).mockRejectedValueOnce(new Error("quota"));
  expect(await mergeFile(await preview())).toMatchObject({ added: 1, preferencesFailed: true });
});

it("keeps preferences created in another window during the database commit", async () => {
  const file = await preview();
  vi.mocked(restoreBackup).mockImplementationOnce(async (_, __, ___, validate) => {
    await validate?.();
    vi.mocked(canRestorePreferences).mockResolvedValue(false);
    return plan;
  });
  expect(await mergeFile(file)).toMatchObject({ added: 1, preferencesFailed: true });
  expect(applyPreferences).not.toHaveBeenCalled();
});

it("applies eligible preferences only after a successful library commit", async () => {
  const file = await preview();
  vi.mocked(restoreBackup).mockImplementationOnce(async (_, __, ___, validate) => {
    await validate?.();
    expect(applyPreferences).not.toHaveBeenCalled();
    return plan;
  });
  expect(await mergeFile(file)).toMatchObject({ added: 1, preferencesFailed: false });
  expect(applyPreferences).toHaveBeenCalledExactlyOnceWith(file.data.preferences);
});

it("requires a fresh preview if local preferences change before the commit", async () => {
  const file = await preview();
  vi.mocked(canRestorePreferences).mockResolvedValue(false);
  vi.mocked(restoreBackup).mockImplementationOnce(async (_, __, ___, validate) => {
    await validate?.();
    return plan;
  });
  await expect(mergeFile(file)).rejects.toBeInstanceOf(PreviewChanged);
  expect(applyPreferences).not.toHaveBeenCalled();
});
