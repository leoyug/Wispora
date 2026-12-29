import { normalizeUrl } from "@/src/capture/normalizeUrl";

export type SavedTab = { order: number; batch: string; group?: { key: string; title: string; color: string } };
export type Page = { url: string; tab?: SavedTab };
export function previewTabs(
  tabs: { index: number; url?: string; title?: string; favIconUrl?: string; groupId?: number }[],
  groups: { id: number; title?: string; color: string }[],
  existing: Set<string>,
) {
  const batch = crypto.randomUUID();
  const seen = new Set<string>();
  return [...tabs]
    .sort((a, b) => a.index - b.index)
    .flatMap((row) => {
      const url = row.url;
      if (!url || !/^https?:\/\//i.test(url) || !URL.canParse(url)) return [];
      const canonical = normalizeUrl(url);
      const duplicate = seen.has(canonical);
      seen.add(canonical);
      const group = groups.find((g) => g.id === row.groupId);
      const tab: SavedTab = {
        batch,
        order: row.index,
        group: group && { key: batch + "-" + group.id, title: group.title ?? "", color: group.color },
      };
      return [
        {
          url,
          title: row.title || url,
          icon: row.favIconUrl,
          host: new URL(url).hostname,
          duplicate,
          existing: existing.has(canonical),
          tab,
        },
      ];
    });
}

export async function readWindow(existing: Set<string>) {
  const grant: Parameters<typeof browser.permissions.request>[0] = {
    permissions: browser.runtime?.getManifest().permissions?.includes("tabs") ? ["tabGroups"] : ["tabs", "tabGroups"],
  };
  if (!(await browser.permissions.request(grant))) return null;
  try {
    const tabs = await browser.tabs.query({ currentWindow: true });
    const groups = await browser.tabGroups.query({ windowId: tabs[0]?.windowId });
    return previewTabs(tabs, groups, existing);
  } finally {
    await browser.permissions.remove(grant);
  }
}

export function orderedPages(items: { id: string; url: string }[], members: { itemId: string; tab?: SavedTab }[]) {
  const tabs = new Map(members.map((m) => [m.itemId, m.tab]));
  const batches = new Map<string, number>();
  return items
    .map(({ id, url }) => {
      const tab = tabs.get(id);
      if (tab && !batches.has(tab.batch)) batches.set(tab.batch, batches.size);
      return { url, tab };
    })
    .sort((a, b) =>
      a.tab && b.tab
        ? batches.get(a.tab.batch)! - batches.get(b.tab.batch)! || a.tab.order - b.tab.order
        : a.tab
          ? -1
          : b.tab
            ? 1
            : 0,
    );
}

export async function openPages(pages: Page[], newWindow: boolean, restore: boolean) {
  const failed: Page[] = [];
  const grouped = new Map<string, number>();
  let windowId: number | undefined;
  let groupFailed = false;
  const grant: Parameters<typeof browser.permissions.request>[0] = { permissions: ["tabGroups"] };
  const allowed = restore && (await browser.permissions.request(grant).catch(() => false));
  try {
    for (const { url, tab } of pages) {
      let id: number | undefined;
      try {
        if (!/^https?:\/\//i.test(url)) throw Error();
        if (newWindow && windowId === undefined) {
          const win = await browser.windows.create({ url });
          windowId = win?.id;
          id = win?.tabs?.[0]?.id;
          if (windowId === undefined) throw Error();
          if (!id && tab?.group && allowed) id = (await browser.tabs.query({ windowId }))[0]?.id;
        } else {
          const created = await browser.tabs.create({ url, active: false, windowId });
          id = created.id;
          windowId = created.windowId;
        }
      } catch {
        failed.push({ url, tab });
        continue;
      }
      if (!restore || !tab?.group) continue;
      if (!allowed || id === undefined) {
        groupFailed = true;
        continue;
      }
      const { key, title, color } = tab.group;
      try {
        const groupId = grouped.get(key);
        if (groupId !== undefined) await browser.tabs.group({ groupId, tabIds: [id] });
        else {
          const next = await browser.tabs.group({ createProperties: { windowId }, tabIds: [id] });
          grouped.set(key, next);
          await browser.tabGroups.update(next, {
            title,
            color: color as Parameters<typeof browser.tabGroups.update>[1]["color"],
          });
        }
      } catch {
        groupFailed = true;
      }
    }
  } finally {
    if (allowed) await browser.permissions.remove(grant);
  }
  return { failed, groupFailed };
}
