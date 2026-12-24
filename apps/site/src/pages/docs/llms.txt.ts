import type { APIRoute } from "astro";

import { markdownIndex } from "../../docs/markdown-copy.js";
import { DOCS_OVERVIEW, DOCS_SECTIONS } from "../../docs/pages.js";
import { settings } from "../../settings.js";

export const GET: APIRoute = () =>
  new Response(
    markdownIndex(DOCS_SECTIONS, DOCS_OVERVIEW.description, settings.origin),
    { headers: { "content-type": "text/plain; charset=utf-8" } },
  );
