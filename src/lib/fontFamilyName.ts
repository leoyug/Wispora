// Read only the SFNT name table. The browser still validates and renders each
// file. Compressed collections without an accessible name use the file label.
export async function fontFamilyName(data: ArrayBuffer) {
  const view = new DataView(data);
  const signature = view.getUint32(0);
  if (signature === 0x774f4632) return;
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
  let best = "",
    priority = 0;
  for (let i = 0; i < count; i++) {
    const offset = 6 + i * 12;
    const platform = table.getUint16(offset);
    const id = table.getUint16(offset + 6);
    if ((platform !== 0 && platform !== 3) || (id !== 1 && id !== 16)) continue;
    const rank = (id === 16 ? 3 : 1) + (table.getUint16(offset + 4) === 0x409 ? 1 : 0);
    if (rank <= priority) continue;
    const length = table.getUint16(offset + 8);
    const start = base + table.getUint16(offset + 10);
    if (length > 512 || start + length > table.byteLength) continue;
    const name = decoder
      .decode(new Uint8Array(table.buffer, start, length))
      .replaceAll("\0", "")
      .trim();
    if (name) {
      best = name;
      priority = rank;
    }
  }
  return best || undefined;
}
