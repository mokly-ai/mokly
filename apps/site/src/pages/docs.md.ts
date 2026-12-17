import type { APIRoute } from "astro";

import { MARKDOWN_TYPE } from "../docs/content-types.mjs";
import { landingTwin } from "../docs/landing.js";

/** The Markdown twin of the documentation landing. */
export const GET: APIRoute = () =>
  new Response(landingTwin(), {
    headers: { "content-type": MARKDOWN_TYPE },
  });
