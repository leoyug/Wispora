import { withRequestedHostPermissions } from "@/src/ai/hostPermissions";
import { shotPreview } from "./fullPageShot";
import { readLimitedHtml } from "./readLimitedHtml";
import { readRemoteMetadata } from "./readRemoteMetadata";

function webUrl(value: string) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid page URL");
  return url;
}

export async function fetchCoverOgImage(value: string) {
  const url = webUrl(value);
  return withRequestedHostPermissions([`${url.protocol}//${url.hostname}/*`], async granted => {
    if (!granted) return "denied";
    const response = await fetch(url, {
      credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error("Page unavailable");
    return readRemoteMetadata(await readLimitedHtml(response), value, response.url).ogImage;
  });
}

// The toolbar click grants activeTab only on the target page. Never capture on load.
export async function requestVisibleCover(value: string, signal: AbortSignal, receive: (file?: File) => void) {
  const url = webUrl(value);
  const dashboard = await browser.tabs.getCurrent();
  if (!dashboard?.id) throw new Error("No dashboard tab");
  if (signal.aborted) return;
  const dashboardId = dashboard.id;
  const target = await browser.tabs.create({ url: url.href, active: false });
  if (!target.id) throw new Error("No target tab");
  const tabId = target.id;
  if (signal.aborted) return;
  async function capture(windowId: number) {
    let file: Parameters<typeof receive>[0];
    try {
      const check = async () => {
        const [active] = await browser.tabs.query({ active: true, windowId });
        if (signal.aborted || !active || active.id !== tabId || !active.url || webUrl(active.url).origin !== url.origin)
          throw new Error("Target changed");
      };
      await check();
      const data = await browser.tabs.captureVisibleTab(windowId, { format: "png" });
      await check();
      file = new File([await (await fetch(data)).blob()], "website.png", { type: "image/png" });
    } catch {
      // Keep the previous cover and report failure in the initiating dashboard.
    }
    if (!signal.aborted) {
      const current = await browser.tabs.get(tabId).catch(() => undefined);
      if (current?.active) await browser.tabs.update(dashboardId, { active: true }).catch(() => undefined);
      if (!signal.aborted) receive(file);
    }
  }
  function cleanup() {
    browser.runtime.onMessage.removeListener(onMessage);
    browser.tabs.onRemoved.removeListener(onRemoved);
    signal.removeEventListener("abort", cleanup);
    clearTimeout(timer);
  }
  function onRemoved(id: number) {
    if (id === tabId) cleanup();
  }
  const onMessage: Parameters<typeof browser.runtime.onMessage.addListener>[0] = (message, sender, respond) => {
    if (sender.id !== browser.runtime.id || sender.tab || message?.type !== "cover:toolbar" || message.tabId !== tabId) return;
    cleanup();
    respond(true);
    void capture(message.windowId);
  };
  const timer = setTimeout(cleanup, 300000);
  signal.addEventListener("abort", cleanup, { once: true });
  browser.runtime.onMessage.addListener(onMessage);
  browser.tabs.onRemoved.addListener(onRemoved);
  try {
    await browser.tabs.update(tabId, { active: true });
  } catch (error) {
    cleanup();
    throw error;
  }
}

export async function captureSavedWebsite(value: string, signal: AbortSignal) {
  const url = webUrl(value);
  return withRequestedHostPermissions([`${url.protocol}//${url.hostname}/*`], async granted => {
    if (!granted) return;
    signal.throwIfAborted();
    const dashboard = await browser.tabs.getCurrent();
    if (!dashboard?.id) throw new Error("Missing dashboard");
    const target = await browser.tabs.create({
      url: url.href, active: true, windowId: dashboard.windowId, openerTabId: dashboard.id,
    });
    if (!target.id) throw new Error("Missing capture tab");
    const id = target.id;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = Date.now() + 20000;
      while (true) {
        signal.throwIfAborted();
        const tab = await browser.tabs.get(id);
        if (!tab.active || Date.now() > deadline) throw new Error("Capture interrupted");
        if (tab.status === "complete" && !tab.pendingUrl && tab.url && tab.url !== "about:blank") {
          if (tab.url !== url.href) throw new Error("Page changed");
          break;
        }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
      const [frame] = await Promise.race([
        browser.scripting.executeScript({ target: { tabId: id }, files: ["/capture-site.js"] }),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Capture timed out")), 30000);
        }),
      ]);
      signal.throwIfAborted();
      const data = frame?.result;
      if (typeof data !== "string" || !data.startsWith("data:image/webp;base64,")) throw new Error("Capture failed");
      const blob = await (await fetch(data)).blob();
      const image = await createImageBitmap(blob);
      try {
        return { blob, width: image.width, height: image.height, preview: await shotPreview(image) };
      } finally { image.close(); }
    } finally {
      clearTimeout(timer);
      const current = await browser.tabs.get(id).catch(() => undefined);
      // Leave a tab the user navigated or pinned alone.
      if (current?.url === url.href && !current.pendingUrl && !current.pinned && current.windowId === dashboard.windowId) {
        if (current.active) await browser.tabs.update(dashboard.id, { active: true }).catch(() => undefined);
        await browser.tabs.remove(id).catch(() => undefined);
      }
    }
  });
}
