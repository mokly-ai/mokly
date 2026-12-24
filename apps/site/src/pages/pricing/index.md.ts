import type { APIRoute } from "astro";

import { pricingMarkdown } from "../../markdown/pricing.js";
import { settings } from "../../settings.js";

export const GET: APIRoute = () =>
  new Response(pricingMarkdown(settings.origin), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
