import { it, expect, vi, afterEach } from "vitest";
import { readWindow } from "./windowTabs";
afterEach(() => {
  vi.unstubAllGlobals();
});
it("returns paste fallback without reading tabs on denial", async () => {
  const query = vi.fn();
  vi.stubGlobal("browser", { permissions: { request: async () => false }, tabs: { query } });
  expect(await readWindow(new Set())).toBeNull();
  expect(query).not.toHaveBeenCalled();
});
it("reads only current window in order and releases permission", async () => {
  const remove = vi.fn(),
    query = vi.fn(async () => [
      { index: 3, url: "https://a.test/#x" },
      { index: 1, url: "chrome://settings" },
      { index: 2, url: "https://a.test", title: "A", groupId: 5 },
    ]);
  vi.stubGlobal("browser", {
    permissions: { request: async () => true, remove },
    tabs: { query },
    windows: { WINDOW_ID_CURRENT: -2 },
    tabGroups: { query: async () => [{ id: 5, title: "Work", color: "blue" }] },
  });
  expect(await readWindow(new Set(["https://a.test/"]))).toMatchObject([
    { title: "A", existing: true, tab: { group: { title: "Work" } } },
    { duplicate: true },
  ]);
  expect(query).toHaveBeenCalledWith({ currentWindow: true });
  expect(remove).toHaveBeenCalledOnce();
});

import { orderedPages, openPages } from "./windowTabs";
it("restores saved order and groups in one new window and isolates failed URLs", async () => {
  const first = { batch: "b", order: 0, group: { key: "b-1", title: "Work", color: "green" } };
  const pages = orderedPages(
    [
      { id: "c", url: "https://failed.test/" },
      { id: "b", url: "https://b.test/" },
      { id: "a", url: "https://a.test/" },
    ],
    [
      { itemId: "b", tab: { ...first, order: 1 } },
      { itemId: "a", tab: first },
    ],
  );
  const group = vi.fn(async () => 18),
    update = vi.fn(),
    create = vi.fn(async () => ({ id: 42, tabs: [{ id: 1 }] }));
  const createTab = vi.fn().mockResolvedValueOnce({ id: 2, windowId: 42 }).mockRejectedValueOnce(new Error());
  vi.stubGlobal("browser", {
    permissions: { request: async () => true, remove: vi.fn() },
    windows: { create },
    tabs: { create: createTab, group },
    tabGroups: { update },
  });
  expect(await openPages(pages, true, true)).toMatchObject({
    groupFailed: false,
    failed: [{ url: "https://failed.test/" }],
  });
  expect(create).toHaveBeenCalledWith({ url: "https://a.test/" });
  expect(createTab).toHaveBeenCalledWith({ url: "https://b.test/", active: false, windowId: 42 });
  expect(update).toHaveBeenCalledWith(18, { title: "Work", color: "green" });
  expect(group).toHaveBeenLastCalledWith({ groupId: 18, tabIds: [2] });
});
