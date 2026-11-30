import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  // When this build was made (UTC), shown in the options so a stale copy can be told from a fresh one.
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace("T", " ")) },
  // Relative asset paths so the built game runs from any folder or host.
  base: "./",
  plugins: [react()],
  // VITE_FAN_PACK=0 builds without the fan pack (DECISIONS D-31): its module is swapped for an empty one.
  resolve: {
    alias: process.env["VITE_FAN_PACK"] === "0" ? [{ find: /^(\.\/|\.\.\/game\/)fanpack$/, replacement: fileURLToPath(new URL("./src/game/fanpack.off.ts", import.meta.url)) }] : [],
  },
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 4000,
    // Models, textures and pictures are separate files, so the page starts as soon as the code has
    // arrived and the browser fetches (and caches) the rest alongside. Fonts and sound stay in the
    // code: fonts so text never flashes, sound so a clip is ready the instant it is called for.
    // INLINE_MODELS=1 also keeps the model files in the code, for hosts that will not serve a .bin file.
    assetsInlineLimit: (file: string, content: Buffer) => /\.(mp3|woff2?|ttf)$/.test(file) || content.length < 4096 || (process.env["INLINE_MODELS"] === "1" && file.endsWith(".bin")),
  },
});
