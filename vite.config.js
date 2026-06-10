import { defineConfig } from "vite";
import { resolve, dirname } from "path";
import { copyFileSync, mkdirSync, existsSync, readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));

function copyExtensionAssets() {
  return {
    name: "copy-extension-assets",
    closeBundle() {
      if (!existsSync("dist/icons")) mkdirSync("dist/icons", { recursive: true });
      if (!existsSync("dist/popup")) mkdirSync("dist/popup", { recursive: true });

      // Icons
      for (const size of [16, 48, 128]) {
        try { copyFileSync(`icons/icon${size}.png`, `dist/icons/icon${size}.png`); } catch {}
      }

      // Manifest
      try { copyFileSync("manifest.json", "dist/manifest.json"); } catch {}

      // Popup HTML: Vite puts it at dist/src/popup/popup.html with ../../popup/ paths.
      // Rewrite to dist/popup/popup.html with ./ relative paths.
      try {
        const html = readFileSync("dist/src/popup/popup.html", "utf8");
        const fixed = html
          .replace(/src="\.\.\/\.\.\/popup\//g, 'src="./')
          .replace(/href="\.\.\/\.\.\/popup\//g, 'href="./');
        writeFileSync("dist/popup/popup.html", fixed);
      } catch (e) {
        console.warn("Popup HTML copy failed:", e.message);
      }
    },
  };
}

export default defineConfig({
  plugins: [copyExtensionAssets()],
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        popup:      resolve(__dirname, "src/popup/popup.html"),
        background: resolve(__dirname, "src/background/background.js"),
        content:    resolve(__dirname, "src/content/content.js"),
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === "background") return "background.js";
          if (chunk.name === "content")    return "content.js";
          return "popup/[name].js";
        },
        chunkFileNames: "popup/[name]-[hash].js",
        assetFileNames: "popup/[name][extname]",
      },
    },
  },
});
