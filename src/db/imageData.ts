function encodeBytes(bytes: Uint8Array) {
  let value = "";
  for (let index = 0; index < bytes.length; index += 8192) value += String.fromCharCode(...bytes.subarray(index, index + 8192));
  return btoa(value);
}

export async function encodeBlob(blob: Blob) {
  return `data:${blob.type || "application/octet-stream"};base64,${encodeBytes(new Uint8Array(await blob.arrayBuffer()))}`;
}

export function decodeCoverBlob(blob: string | Blob) {
  if (blob instanceof Blob) return blob;
  const match = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(blob);
  if (!match) throw new Error("备份中的封面图片格式无效。");
  const binary = atob(match[2]!);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new Blob([bytes], { type: match[1] });
}
