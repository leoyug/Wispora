import { version } from "../../package.json";

// Keep Chromium upgrades monotonic across the public renumbering from 0.21.0.
export const productVersion = version;
export function toManifestVersion(value: string) {
  return `1.${value}`;
}

export function displayUpdateVersion(value?: string) {
  return value?.replace(/^1\.(?=\d+\.\d+\.\d+$)/, "");
}
