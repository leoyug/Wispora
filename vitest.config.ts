import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, "**/.worktrees/**"],
    css: { include: [/\.css\?raw$/] },
  },
  resolve: {
    alias: {
      "@": decodeURIComponent(new URL(".", import.meta.url).pathname),
    },
  },
});
