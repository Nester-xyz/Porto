import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const STORE_EXTENSION_ID = "ckilhjdflnaakopknngigiggfpnjaaop";

// Chrome's extension ID is the first 128 bits of SHA-256 over the public key,
// written with the letters a-p instead of hex digits.
const extensionIdFromKey = (base64Key) => {
  const hex = createHash("sha256")
    .update(Buffer.from(base64Key, "base64"))
    .digest("hex")
    .slice(0, 32);
  return [...hex]
    .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
    .join("");
};

// Local testing only: when PORTO_EXTENSION_KEY is set (in the gitignored
// .env.local), write it into dist/manifest.json so the unpacked build gets
// the Chrome Web Store extension ID. Bluesky OAuth then redirects back to the
// registered https://<store-id>.chromiumapp.org/oauth2. CI never sets it, so
// release zips are unchanged.
const pinExtensionKey = (rawKey) => ({
  name: "porto-pin-extension-key",
  apply: "build",
  closeBundle() {
    if (!rawKey) return;
    // Accept the key as one line or as pasted PEM (dash counts can be off).
    const key = rawKey
      .replace(/-+\s*(BEGIN|END) PUBLIC KEY\s*-+/g, "")
      .replace(/\s+/g, "");
    const manifestPath = resolve(import.meta.dirname, "dist", "manifest.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    manifest.key = key;
    writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

    const id = extensionIdFromKey(key);
    if (id === STORE_EXTENSION_ID) {
      console.log(
        `\n[porto] dist/manifest.json pinned to the Chrome Web Store ID ${id} (local build only).`,
      );
    } else {
      console.warn(
        `\n[porto] PORTO_EXTENSION_KEY gives extension ID ${id}, not the store ID ${STORE_EXTENSION_ID}. Bluesky sign-in will still fail; check the key.`,
      );
    }
  },
});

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

export default defineConfig(({ mode }) => ({
  plugins: [
    react(),
    tailwindcss(),
    atprotoZod4Compat(),
    pinExtensionKey(
      loadEnv(mode, import.meta.dirname, "PORTO_").PORTO_EXTENSION_KEY,
    ),
  ],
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
}));
