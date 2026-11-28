import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths so the built demo runs from any folder or host.
  base: "./",
  plugins: [react()],
  // Fonts are inlined so the demo can ship as a single self-contained page.
  build: { target: "es2022", chunkSizeWarningLimit: 1500, assetsInlineLimit: 200_000 },
});
