import type { APIRoute } from "astro";

import { homeMarkdown } from "../markdown/home.js";
import { settings } from "../settings.js";

export const GET: APIRoute = () =>
  new Response(homeMarkdown(settings.origin), {
    headers: { "content-type": "text/markdown; charset=utf-8" },
  });
