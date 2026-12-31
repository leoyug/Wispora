import type { PageCapture } from "./types";

// MV3 workers have no DOM. Only an extension dashboard can receive the HTML.
export async function remoteArticle(html: string, metadata: PageCapture) {
  const clients = (
    globalThis as unknown as {
      clients: {
        matchAll(options: {
          type: string;
          includeUncontrolled: boolean;
        }): Promise<Array<{ url: string; postMessage(data: unknown, transfer: Transferable[]): void }>>;
      };
    }
  ).clients;
  const dashboard = (await clients.matchAll({ type: "window", includeUncontrolled: true })).find(
    (client) => client.url.split(/[?#]/)[0] === browser.runtime.getURL("/dashboard.html"),
  );
  if (!dashboard) return metadata;
  const channel = new MessageChannel();
  return new Promise<PageCapture>((resolve) => {
    const finish = (result: PageCapture) => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(result);
    };
    const timer = setTimeout(() => finish(metadata), 8000);
    channel.port1.onmessage = ({ data }) => finish({ ...metadata, ...data });
    try {
      dashboard.postMessage({ type: "wispora:extract", html, url: metadata.url }, [channel.port2]);
    } catch {
      finish(metadata);
    }
  });
}
