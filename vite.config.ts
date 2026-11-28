/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, transformWithEsbuild, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

const THEME_SOURCE = fileURLToPath(new URL("./src/lib/documentTheme.ts", import.meta.url));
const THEME_SCRIPT = "theme-init.js";

// A classic external script, not inline: it must block first paint, and the Tauri CSP (script-src 'self') rejects inline code.
function prePaintTheme(): Plugin {
  let mode = "";
  const compile = async () => {
    const source = await readFile(THEME_SOURCE, "utf8");
    const { code } = await transformWithEsbuild(source, THEME_SOURCE, {
      format: "iife",
      globalName: "theme",
      target: "es2020",
      minify: true,
    });
    return `(function(){${code}theme.applyInitialDocumentTheme(${JSON.stringify(mode)},window)})();\n`;
  };

  return {
    name: "feathertype-pre-paint-theme",
    configResolved(config) {
      mode = config.mode;
    },
    configureServer(server) {
      // Compiled ahead of the first request: the page cannot paint while it waits for this script.
      const recompile = () => {
        const next = compile();
        next.catch(() => {});
        return next;
      };
      let compiled = recompile();
      server.watcher.on("change", (file) => {
        if (resolve(file) === THEME_SOURCE) compiled = recompile();
      });
      server.middlewares.use(`/${THEME_SCRIPT}`, (_req, res, next) => {
        compiled.then((code) => {
          res.setHeader("Content-Type", "text/javascript");
          res.end(code);
        }, next);
      });
    },
    async generateBundle() {
      this.emitFile({ type: "asset", fileName: THEME_SCRIPT, source: await compile() });
    },
    transformIndexHtml() {
      return [{ tag: "script", attrs: { src: `/${THEME_SCRIPT}` }, injectTo: "head" }];
    },
  };
}

// The Vite manifest names chunks but not the modules inside them, which scripts/check-bundle.mjs needs.
function chunkGraph(): Plugin {
  return {
    name: "feathertype-chunk-graph",
    apply: "build",
    generateBundle(_options, bundle) {
      const root = process.cwd().replaceAll("\\", "/");
      const chunks: Record<string, { imports: string[]; modules: string[] }> = {};
      for (const output of Object.values(bundle)) {
        if (output.type !== "chunk") continue;
        chunks[output.fileName] = {
          imports: output.imports,
          modules: output.moduleIds.map((id) => id.replaceAll("\\", "/").replace(root, "")),
        };
      }
      this.emitFile({ type: "asset", fileName: ".vite/chunk-graph.json", source: JSON.stringify(chunks) });
    },
  };
}

const GLOBALS_CSS = fileURLToPath(new URL("./src/globals.css", import.meta.url));

function colorToken(name: string): string {
  const match = readFileSync(GLOBALS_CSS, "utf8").match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{3,8})\\b`, "i"));
  if (!match) throw new Error(`globals.css has no hex value for --color-${name}`);
  return match[1];
}

// Kept out of the precache: only .docx import/export needs them, so they are cached on first use instead.
const OFFICE_LIB = /[\\/]node_modules[\\/](mammoth|docx)[\\/]/;

function chunkFileName(chunk: { name: string; moduleIds: string[] }): string {
  const lib = chunk.moduleIds.map((id) => OFFICE_LIB.exec(id)?.[1]).find(Boolean);
  return `assets/${lib ?? chunk.name}-[hash].js`;
}

// The desktop app ships its files locally, so it gets no service worker or theme-color.
// Disabled rather than left out, so `virtual:pwa-register` still resolves (to a no-op) there.
function webApp(mode: string): Plugin[] {
  const isDesktop = mode === "tauri";
  const background = colorToken("editor-bg");
  return [
    {
      name: "feathertype-theme-color",
      transformIndexHtml: () =>
        isDesktop ? [] : [{ tag: "meta", attrs: { name: "theme-color", content: background }, injectTo: "head" }],
    },
    VitePWA({
      disable: isDesktop,
      registerType: "prompt",
      injectRegister: false,
      // A website with offline loading, not an installable app: the desktop app covers installing.
      manifest: false,
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg}"],
        globIgnores: ["assets/mammoth-*.js", "assets/docx-*.js"],
        navigateFallback: "index.html",
        // Direct requests for files (og-image.png, sw.js) must not get the app shell.
        navigateFallbackDenylist: [/\/[^/]+\.[^/]+$/],
        runtimeCaching: [
          {
            urlPattern: ({ sameOrigin, url }) => sameOrigin && /^\/assets\/(mammoth|docx)-/.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "office-libs", expiration: { maxEntries: 4 } },
          },
          {
            urlPattern: ({ url }) => url.origin === "https://api.github.com" && url.pathname.endsWith("/releases"),
            handler: "NetworkFirst",
            options: {
              cacheName: "github-releases",
              networkTimeoutSeconds: 5,
              expiration: { maxEntries: 1, maxAgeSeconds: 7 * 24 * 60 * 60 },
            },
          },
        ],
      },
    }),
  ];
}

// decode-named-character-reference's "browser" build decodes through the DOM, which a worker does not have.
function workerSafeEntities(): Plugin {
  return {
    name: "feathertype-worker-safe-entities",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (source !== "decode-named-character-reference") return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      return resolved && { ...resolved, id: resolved.id.replace(/index\.dom\.js$/, "index.js") };
    },
  };
}

const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(async ({ mode }) => ({
  plugins: [react(), tailwindcss(), prePaintTheme(), chunkGraph(), ...webApp(mode)],
  worker: { plugins: () => [workerSafeEntities()] },

  build: {
    rollupOptions: {
      output: { chunkFileNames: chunkFileName },
    },
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
  },
}));
