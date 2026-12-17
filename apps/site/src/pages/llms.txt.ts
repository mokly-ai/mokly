import type { APIRoute } from "astro";

import { LLMS_TYPE } from "../docs/content-types.mjs";
import { llmsDocument } from "../docs/llms.js";
import { DOCS_OVERVIEW, DOCS_SECTIONS } from "../docs/pages.js";
import { settings } from "../settings.js";

/** The index of the agent-readable documentation, from the merged page list. */
export const GET: APIRoute = () =>
  new Response(llmsDocument(settings.origin, DOCS_OVERVIEW, DOCS_SECTIONS), {
    headers: { "content-type": LLMS_TYPE },
  });
