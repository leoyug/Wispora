export async function readLimitedHtml(response: Response, limit = 2_000_000) {
  const declaredSize = Number(response.headers.get("content-length") || 0);
  if (declaredSize > limit) throw new Error("网页内容超过 2 MB，已停止补全。");
  if (!response.body) return (await response.text()).slice(0, limit);

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let html = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    received += value.byteLength;
    if (received > limit) {
      await reader.cancel();
      throw new Error("网页内容超过 2 MB，已停止补全。");
    }
    html += decoder.decode(value, { stream: true });
  }
  return html + decoder.decode();
}
