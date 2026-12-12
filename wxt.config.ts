import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";
import { readFileSync } from "node:fs";
import { toManifestVersion } from "./src/lib/extensionVersion";

// WXT can restart in-process with a cached package.json after a version change.
const { description, version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

export default defineConfig({
  outDir: process.env.WISPORA_CHECK_BUILD === "1" ? ".output/check" : ".output",
  outDirTemplate: "{{browser}}-mv{{manifestVersion}}",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Wispora",
    version: toManifestVersion(version),
    version_name: version,
    description,
    permissions: ["activeTab", "scripting", "storage"],
    optional_host_permissions: ["http://*/*", "https://*/*"],
    icons: {
      16: "icon/16.png",
      32: "icon/32.png",
      48: "icon/48.png",
      128: "icon/128.png",
    },
    action: {
      default_title: "打开 Wispora",
      default_icon: {
        16: "icon/16.png",
        32: "icon/32.png",
        48: "icon/48.png",
        128: "icon/128.png",
      },
    },
    web_accessible_resources: [
      {
        resources: ["assets/logo.svg", "assets/wordmark.svg", "assets/brand-lockup.svg"],
        matches: ["http://*/*", "https://*/*"],
      },
    ],
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
