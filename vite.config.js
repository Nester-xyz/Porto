import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

// @atproto/* still declares zod 3, but package.json "overrides" pins zod 4 to
// fix GHSA-mrhx-c7xc-m3w5. The one zod 3-only API they use at runtime is
// ZodError#errors in @atproto/oauth-resolver; zod 4 only has #issues (which
// zod 3 also has). Without this, a metadata validation error surfaces as a
// TypeError and skips the resolver's PDS -> entryway fallback.
// Remove this plugin and the override once @atproto depends on zod 4.
const atprotoZod4Compat = () => ({
  name: "atproto-zod4-compat",
  transform: {
    filter: { id: /@atproto[\\/]oauth-resolver[\\/]dist[\\/]oauth-resolver-error\.js$/ },
    handler(code) {
      const patched = code.replaceAll("cause.errors[0]", "cause.issues[0]");
      if (/\.errors\[/.test(patched)) {
        this.error(
          "atproto-zod4-compat: @atproto/oauth-resolver changed; review its ZodError usage before building with zod 4",
        );
      }
      return { code: patched, map: null };
    },
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), atprotoZod4Compat()],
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
