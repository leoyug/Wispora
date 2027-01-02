navigator.serviceWorker?.addEventListener("message", async (event) => {
  const port = event.ports[0];
  if (!port || event.data?.type !== "wispora:extract" || !(event.source instanceof ServiceWorker)) return;
  try {
    const { prepareArticle, extractArticle, articleFields } = await import("./articleExtraction");
    const { html, url } = event.data;
    const doc = new DOMParser().parseFromString(html, "text/html");
    const prepared = prepareArticle(doc, url);
    let result = extractArticle(prepared);
    if (result.needsFallback) {
      const { backupExtractor } = await import("./backupExtractor");
      result = extractArticle(prepared, (clone) => backupExtractor(clone, url), result);
    }
    port.postMessage(articleFields(result));
  } catch {
    port.postMessage({});
  } finally {
    port.close();
  }
});
