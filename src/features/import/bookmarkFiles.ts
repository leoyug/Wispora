import type { CreateSavedItemInput, LibraryItem } from "@/src/domain/inspiration";

export type BookmarkRecord = CreateSavedItemInput & { favorite?: boolean };
export type BookmarkFormat = "html" | "csv";
type ExportItem = Pick<LibraryItem, "url" | "title" | "description" | "kind" | "tags" | "isFavorite">;

function safeUrl(value: string) {
  try {
    const url = new URL(value.trim());
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url.href;
  } catch { /* Count malformed links as skipped. */ }
}

function csvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false, closed = false;
  for (let i = 0; i <= text.length; i++) {
    const char = text[i] ?? "\n";
    if (quoted) {
      if (char !== '"') field += char;
      else if (text[i + 1] === '"') { field += '"'; i++; }
      else { quoted = false; closed = true; }
    } else if (char === "," || char === "\n" || char === "\r") {
      row.push(field);
      field = "";
      closed = false;
      if (char !== ",") {
        if (row.some(value => value.trim())) rows.push(row);
        row = [];
        if (char === "\r" && text[i + 1] === "\n") i++;
      }
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (closed || char === '"') throw new Error("CSV");
    else field += char;
  }
  if (quoted) throw new Error("CSV");
  return rows;
}

const formula = /^(?:\s*[=+@\-＝＋＠－]|[\t\r\n])/u;
function csvField(value: string) {
  const safe = formula.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function parseTags(value: string): string[] {
  if (value.startsWith("[")) {
    try {
      const tags = JSON.parse(value);
      if (Array.isArray(tags) && tags.every(tag => typeof tag === "string")) return tags;
    } catch { /* Also accept ordinary delimited tags. */ }
  }
  return value.split(/[,，;；|]/).map(tag => tag.trim()).filter(Boolean);
}

export function parseBookmarks(text: string, format: BookmarkFormat) {
  const records: BookmarkRecord[] = [];
  let invalid = 0;
  if (format === "html") {
    // Keep imported markup inert, including images and scripts.
    const template = document.createElement("template");
    template.innerHTML = text;
    for (const anchor of template.content.querySelectorAll("a[href]")) {
      const url = safeUrl(anchor.getAttribute("href") ?? "");
      if (url) records.push({ kind: "website", url, title: anchor.textContent?.trim() });
      else invalid++;
    }
  } else {
    const [header, ...rows] = csvRows(text.replace(/^\uFEFF/, ""));
    const keys = header?.map(key => key.trim().toLowerCase()) ?? [];
    const index = (...names: string[]) => keys.findIndex(key => names.includes(key));
    const link = index("url", "link", "href", "网址", "链接", "地址");
    if (link < 0) throw new Error("URL");
    for (const row of rows) {
      const url = safeUrl(row[link] ?? "");
      if (!url || row.length > keys.length) { invalid++; continue; }
      const get = (...names: string[]) => {
        const value = row[index(...names)] ?? "";
        return value.startsWith("'") && formula.test(value.slice(1)) ? value.slice(1) : value;
      };
      const type = get("kind", "type", "类型").trim().toLowerCase();
      records.push({
        url, title: get("title", "name", "标题", "名称"),
        kind: type === "article" || type === "文章" ? "article" : type === "follow" || type === "关注源" ? "follow" : "website",
        description: get("description", "notes", "描述", "备注"),
        tags: parseTags(get("tags", "标签")),
        favorite: /^(true|1|yes|是)$/i.test(get("favorite", "isfavorite", "星标").trim()),
      });
    }
  }
  return { records, invalid };
}

function escapeHtml(text: string) {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export function serializeBookmarks(items: ExportItem[], format: BookmarkFormat) {
  const links = items.filter(item => safeUrl(item.url));
  if (format === "csv") {
    return "\uFEFFurl,title,kind,description,tags,favorite\r\n" + links.map(item =>
      [item.url, item.title, item.kind, item.description, JSON.stringify(item.tags), String(item.isFavorite)]
        .map(csvField).join(",")).join("\r\n");
  }
  return [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Wispora</TITLE>", "<H1>Wispora</H1>", "<DL><p>",
    ...links.map(item => '    <DT><A HREF="' + escapeHtml(item.url) + '">' + escapeHtml(item.title) + "</A>"),
    "</DL><p>",
  ].join("\n");
}

export function downloadBookmarks(items: ExportItem[], format: BookmarkFormat) {
  const type = format === "csv" ? "text/csv" : "text/html";
  const blob = new Blob([serializeBookmarks(items, format)], { type: type + ";charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Wispora-" + new Date().toISOString().slice(0, 10) + "." + format;
  try { link.click(); } finally { setTimeout(() => URL.revokeObjectURL(link.href), 30000); }
}
