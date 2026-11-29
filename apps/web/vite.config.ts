import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Relative asset paths so the built game runs from any folder or host.
  base: "./",
  plugins: [react()],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 4000,
    // Models, textures and pictures are separate files, so the page starts as soon as the code has
    // arrived and the browser fetches (and caches) the rest alongside. Fonts and sound stay in the
    // code: fonts so text never flashes, sound so a clip is ready the instant it is called for.
    assetsInlineLimit: (file: string, content: Buffer) => /\.(mp3|woff2?|ttf)$/.test(file) || content.length < 4096,
  },
});
