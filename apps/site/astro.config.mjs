import { satteri } from "@astrojs/markdown-satteri";
import react from "@astrojs/react";
import { defineConfig } from "astro/config";

import { codePanel } from "./src/docs/code-panel.ts";
import { servedContentType } from "./src/docs/content-types.mjs";
import { guideDocument } from "./src/docs/guides.ts";
import { referenceDocument } from "./src/docs/reference.ts";
import { sampleFence, sampleTransformer } from "./src/docs/sample-fence.ts";
import { settings } from "./src/settings.ts";

const contentSecurityPolicy =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";

export default defineConfig({
  integrations: [react()],
  markdown: {
    processor: satteri({
      hastPlugins: [sampleFence, codePanel, guideDocument, referenceDocument],
    }),
    // The high-contrast GitHub themes keep highlighted tokens at 4.5:1 against
    // the code panel surface in each scheme, as docs/protocol/cloud/site-docs.md
    // requires of every fence the guides use.
    shikiConfig: {
      transformers: [sampleTransformer],
      defaultColor: false,
      themes: {
        dark: "github-dark-high-contrast",
        light: "github-light-high-contrast",
      },
      wrap: true,
    },
  },
  output: "static",
  server: {
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Content-Security-Policy": contentSecurityPolicy,
    },
  },
  site: settings.origin,
  trailingSlash: "always",
  build: { format: "directory", inlineStylesheets: "auto" },
  vite: {
    preview: {
      // Every preview, from `astro preview` in the foreground or the
      // background or from the preview API, gives the Markdown twins and
      // /llms.txt the content types that public/_headers gives them on Pages.
      // Astro's preview takes no Vite plugin but passes `vite.preview` on to
      // Vite, which runs the bypass of a proxy entry before its static files.
      // This entry proxies nothing: its bypass sets the type and keeps the
      // request URL, and the static handler keeps a type that is already set.
      proxy: {
        "/": {
          bypass(request, response) {
            const url = request.url ?? "/";
            const type = servedContentType(url.replace(/[?#].*$/s, ""));
            if (type) response?.setHeader("Content-Type", type);
            return url;
          },
        },
      },
    },
  },
});
