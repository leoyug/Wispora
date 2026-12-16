import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    css: { include: [/\.css\?raw$/] },
  },
  resolve: {
    alias: {
      "@": decodeURIComponent(new URL(".", import.meta.url).pathname),
    },
  },
});
