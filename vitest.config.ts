import { defineConfig } from "vitest/config";

// Own config so vitest does not inherit vite.config.ts, whose root is the web app.
export default defineConfig({
  test: { root: import.meta.dirname, include: ["test/**/*.test.ts"] },
});
