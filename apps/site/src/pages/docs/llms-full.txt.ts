import type { APIRoute } from "astro";

import { markdownFull } from "../../docs/markdown-copy.js";
import { DOCS_PAGES } from "../../docs/pages.js";
import { settings } from "../../settings.js";

export const GET: APIRoute = () =>
  new Response(markdownFull(DOCS_PAGES, settings.origin), {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
