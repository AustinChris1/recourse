import { resolve } from "node:path";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";

const web = resolve(import.meta.dirname, "web");

export default defineConfig({
  root: web,
  plugins: [react(), tailwindcss()],
  build: {
    outDir: resolve(import.meta.dirname, "public"),
    emptyOutDir: true,
    rollupOptions: { input: { main: resolve(web, "index.html"), live: resolve(web, "live/index.html"), docs: resolve(web, "docs/index.html") } },
  },
  // Local dev: the gatekeeper (pnpm gatekeeper) serves the API on :8402.
  server: { proxy: { "/v1": "http://localhost:8402" } },
});
