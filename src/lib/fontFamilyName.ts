// Read only the SFNT name table. The browser still validates and renders each
// file. Compressed collections without an accessible name use the file label.
export async function readFontNames(data: ArrayBuffer) {
  const view = new DataView(data);
  const signature = view.getUint32(0);
  if (signature === 0x774f4632) return readWoff2(view);
  const woff = signature === 0x774f4646;
  const count = view.getUint16(woff ? 12 : 4);
  for (let i = 0; i < count; i++) {
    const record = woff ? 44 + 20 * i : 12 + 16 * i;
    if (view.getUint32(record) !== 0x6e616d65) continue;
    const start = view.getUint32(record + (woff ? 4 : 8));
    const size = view.getUint32(record + 12);
    if (size > 2_000_000) return;
    const length = woff ? view.getUint32(record + 8) : size;
    let bytes = data.slice(start, start + length);
    if (woff && length < size) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate"));
      bytes = await new Response(stream).arrayBuffer();
    }
    return readNames(new DataView(bytes));
  }
}

function readNames(table: DataView) {
  const count = table.getUint16(2),
    base = table.getUint16(4);
  const decoder = new TextDecoder("utf-16be");
  let postscriptName: string | undefined;
  let best = "",
    priority = 0;
  for (let i = 0; i < count; i++) {
    const offset = 6 + i * 12;
    const platform = table.getUint16(offset);
    const id = table.getUint16(offset + 6);
    if ((platform !== 0 && platform !== 3) || (id !== 1 && id !== 16 && id !== 6)) continue;
    const rank = (id === 16 ? 3 : 1) + (table.getUint16(offset + 4) === 0x409 ? 1 : 0);
    if (id !== 6 && rank <= priority) continue;
    const length = table.getUint16(offset + 8);
    const start = base + table.getUint16(offset + 10);
    if (length > 512 || start + length > table.byteLength) continue;
    const name = decoder
      .decode(new Uint8Array(table.buffer, start, length))
      .replaceAll("\0", "")
      .trim();
    if (id === 6) {
      if (/^[!-~]{1,63}$/.test(name)) postscriptName ??= name;
      continue;
    }
    if (name) {
      best = name;
      priority = rank;
    }
  }
  return { family: best || undefined, postscriptName };
}

export type LocalFace = { family: string; postscriptName: string; style: string };

// Local Font Access returns a record per face. Prefer the default upright face.
export function localFontNames(faces: LocalFace[]) {
  const names = new Map<string, string>();
  for (const face of faces) {
    if (!names.has(face.family) || /^(regular|normal|roman|book|常规|標準)$/i.test(face.style))
      names.set(face.family, face.postscriptName);
  }
  return names;
}

// WOFF2 stores all tables in one Brotli stream. Only locate the untransformed
// name table. Glyph reconstruction and validation remain the browser's job.
async function readWoff2(view: DataView) {
  if (view.getUint32(4) === 0x74746366) return; // font collection
  const count = view.getUint16(12);
  const compressed = view.getUint32(20);
  let cursor = 48;
  function uintBase128() {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = view.getUint8(cursor++);
      if (byte === 128 && !i) break;
      value = value * 128 + (byte & 127);
      if (value > 0xffffffff) break;
      if (!(byte & 128)) return value;
    }
    throw Error("Invalid WOFF2 length");
  }

  let total = 0;
  let start = 0;
  let size = 0;
  for (let i = 0; i < count; i++) {
    const flags = view.getUint8(cursor++);
    let tag = flags & 63;
    if (tag === 63) {
      tag = view.getUint32(cursor);
      cursor += 4;
    }
    const original = uintBase128();
    // glyf and loca invert the usual transform version convention.
    const outlines = tag === 10 || tag === 11 || tag === 0x676c7966 || tag === 0x6c6f6361;
    const transformed = (flags >>> 6) !== (outlines ? 3 : 0);
    if (tag === 5 || tag === 0x6e616d65) {
      if (transformed || original > 2_000_000) return;
      start = total;
      size = original;
    }
    total += transformed ? uintBase128() : original;
    if (total > 64 * 1024 * 1024) return;
  }
  if (!size || !compressed || cursor + compressed > view.byteLength) return;
  const { decompress } = await import("brotli/decompress");
  const tables = decompress(new Uint8Array(view.buffer, cursor, compressed), total);
  if (tables.length !== total) return;
  return readNames(new DataView(tables.slice(start, start + size).buffer));
}
