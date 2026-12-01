import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "src"),
    },
  },
  build: {
    outDir: "dist",
    rolldownOptions: {
      input: {
        background: "src/background.tsx",
        main: resolve(import.meta.dirname, "index.html"),
        welcome: resolve(import.meta.dirname, "welcome.html"),
      },
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name].[hash].js",
        format: "esm",
        dir: "dist",
      },
    },
  },
});
