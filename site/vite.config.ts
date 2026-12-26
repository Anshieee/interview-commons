import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// The site is plain files: no server and no database. `base` is relative so the same build
// works at a domain's root and under /interview-commons/ on GitHub Pages.
export default defineConfig({
  base: "./",
  plugins: [react()],
  server: { host: "127.0.0.1", port: 5193, strictPort: true },
  preview: { host: "127.0.0.1", port: 4193, strictPort: true },
});
