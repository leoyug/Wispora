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
    permissions: ["activeTab", "scripting", "storage", "alarms"],
    optional_permissions: ["tabs", "tabGroups"],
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
  hooks: {
    "build:manifestGenerated"(_, manifest) {
      // WXT requires tabs for hot reload, so only production can request it at runtime.
      if (manifest.permissions?.includes("tabs")) {
        manifest.optional_permissions = manifest.optional_permissions?.filter(permission => permission !== "tabs");
      }
    },
    "vite:build:extendConfig"(entries, config) {
      // Only the dashboard can load shared modules. Injected scripts stay self-contained.
      if (!entries.some((entry) => entry.name === "dashboard")) return;
      const output = config.build?.rollupOptions?.output;
      if (!output || Array.isArray(output)) return;
      output.codeSplitting = {
        groups: [
          { name: "react-runtime", test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
          { name: "accessibility", test: /[\\/]node_modules[\\/](@react-aria|@react-stately|react-aria|react-stately|react-aria-components)[\\/]/ },
          { name: "database", test: /[\\/]node_modules[\\/]dexie[\\/]/ },
        ],
      };
    },
  },
  vite: () => ({
    // Standalone Vite previews use the default cache and may replace live extension dependencies.
    cacheDir: "node_modules/.vite-wxt",
    plugins: [tailwindcss()],
  }),
});
