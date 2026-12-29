import { BackupFileError, damaged, maxBytes } from "./backupArchive";
import { fileId } from "./localFiles";

// WSP1 | encrypted | archive salt (16) | volume count (u32) | zero-based index (u32).
// The entire header is authenticated. A fresh salt derives an independent key for each export.
const magic = "WSP1";
const headerSize = 29;
export const volumeSize = 64 * 1024 ** 2;
const chunk = volumeSize;

// A single encrypted file concatenates authenticated WSP1 records. The last can be shorter.
export async function backupFile(archive: Blob, password: string) {
  if (!password) return archive;
  const parts = await splitArchive(archive, password);
  return new Blob(parts);
}
const badSet = "请选择同一份备份的所有分卷，确保没有缺卷或重复。";
const passwordError = "密码错误或备份文件已损坏。";
async function derive(password: string, salt: Uint8Array<ArrayBuffer>) {
  const material = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 600000, hash: "SHA-256" },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
function params(header: Uint8Array<ArrayBuffer>) {
  return { name: "AES-GCM", iv: header.slice(-12), additionalData: header };
}
export async function splitArchive(file: Blob, password = "", size = chunk) {
  if (!password && file.size <= size && file.size <= maxBytes) return [file];
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = password ? await derive(password, salt) : null;
  const parts: Blob[] = [];
  const count = Math.ceil(file.size / size);
  for (let index = 0; index < count; index++) {
    const header = new Uint8Array(headerSize);
    header.set(new TextEncoder().encode(magic));
    header[4] = Number(!!key);
    header.set(salt, 5);
    const view = new DataView(header.buffer);
    view.setUint32(21, count);
    view.setUint32(25, index);
    const body = file.slice(index * size, (index + 1) * size);
    if (key) parts.push(new Blob([header, await crypto.subtle.encrypt(params(header), key, await body.arrayBuffer())]));
    else parts.push(new Blob([header, body, await fileId(new Blob([header, body]))]));
  }
  return parts;
}
export async function protectedBackup(file: Blob) {
  return (await file.slice(0, 5).text()) === magic + "\x01";
}
export async function joinArchive(files: Blob[], password = "") {
  const first = files[0];
  if (!first || files.length > 64) throw new BackupFileError(badSet);
  if ((await first.slice(0, 4).text()) !== magic) {
    if (files.length !== 1) throw new BackupFileError(badSet);
    return { file: first, extended: false };
  }
  if (files.length === 1 && first.size > chunk + headerSize + 16 && (await protectedBackup(first))) {
    const stride = chunk + headerSize + 16;
    const count = Math.ceil(first.size / stride);
    if (count > 64) throw new BackupFileError(damaged);
    files = Array.from({ length: count }, (_, index) => first.slice(index * stride, (index + 1) * stride));
  }
  const headers = await Promise.all(
    files.map(async (file) => new Uint8Array(await file.slice(0, headerSize).arrayBuffer())),
  );
  const base = headers[0]!;
  const ordered: Blob[] = [];
  for (const [i, header] of headers.entries()) {
    const view = new DataView(header.buffer);
    if (
      header.length !== headerSize ||
      header[4]! > 1 ||
      !header.slice(0, 25).every((b, j) => base[j] === b) ||
      view.getUint32(21) !== files.length
    )
      throw new BackupFileError(badSet);
    const index = view.getUint32(25);
    if (index >= files.length || ordered[index]) throw new BackupFileError(badSet);
    const part = files[i]!;
    if (part.size > chunk + headerSize + 64) throw new BackupFileError(damaged);
    ordered[index] = part;
  }
  const key = base[4] ? await derive(password, base.slice(5, 21)) : null;
  const bodies: Blob[] = [];
  for (const part of ordered) {
    if (key) {
      try {
        const header = new Uint8Array(await part.slice(0, headerSize).arrayBuffer());
        bodies.push(
          new Blob([await crypto.subtle.decrypt(params(header), key, await part.slice(headerSize).arrayBuffer())]),
        );
      } catch {
        throw new BackupFileError(passwordError);
      }
    } else {
      if ((await fileId(part.slice(0, -64))) !== (await part.slice(-64).text())) throw new BackupFileError(damaged);
      bodies.push(part.slice(headerSize, -64));
    }
  }
  return { file: new Blob(bodies), extended: true };
}
