export function highlightSearchText(text: string, terms: readonly string[]) {
  const lower = text.toLocaleLowerCase();
  // Lowercasing can expand a character (İ → i + combining dot). Only build
  // an index map when offsets in the folded string differ from the original.
  const sourceOffsets: Array<{ start: number; end: number }> = [];
  if (lower.length !== text.length) {
    let index = 0;
    for (const character of text) {
      const width = character.toLocaleLowerCase().length;
      const span = { start: index, end: index + character.length };
      for (let i = 0; i < width; i++) sourceOffsets.push(span);
      index += character.length;
    }
  }

  const ranges: Array<[number, number]> = [];
  for (const term of terms) {
    if (!term) continue;
    const needle = term.toLocaleLowerCase();
    let offset = lower.indexOf(needle);
    while (offset >= 0) {
      const end = offset + needle.length;
      ranges.push([sourceOffsets[offset]?.start ?? offset, sourceOffsets[end - 1]?.end ?? end]);
      offset = lower.indexOf(needle, end);
    }
  }
  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges.sort((a, b) => a[0] - b[0])) {
    const previous = merged.at(-1);
    if (previous && start <= previous[1]) previous[1] = Math.max(previous[1], end);
    else merged.push([start, end]);
  }
  const parts: Array<{ text: string; match: boolean }> = [];
  let offset = 0;
  for (const [start, end] of merged) {
    if (start > offset) parts.push({ text: text.slice(offset, start), match: false });
    parts.push({ text: text.slice(start, end), match: true }); offset = end;
  }
  if (offset < text.length) parts.push({ text: text.slice(offset), match: false });
  return parts;
}
