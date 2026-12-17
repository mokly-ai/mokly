import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import test from "node:test";

import config from "../astro.config.mjs";
import { sitePath } from "../src/workspace.js";

const CORS_HEADER = "Access-Control-Allow-Origin";
const CSP_HEADER_NAME = "Content-Security-Policy";
const CSP_HEADER =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
const MARKDOWN_TYPE = "text/markdown; charset=utf-8";
const LLMS_TYPE = "text/plain; charset=utf-8";

test("Cloudflare Pages lets any origin read the public static files and types the agent docs", async () => {
  assert.equal(
    await readFile(sitePath("public", "_headers"), "utf8"),
    `/*\n  ${CORS_HEADER}: *\n  Content-Security-Policy: ${CSP_HEADER}\n` +
      `/*.md\n  Content-Type: ${MARKDOWN_TYPE}\n` +
      `/llms.txt\n  Content-Type: ${LLMS_TYPE}\n`,
  );
});

test("local Astro preview serves the same public-resource header and agent-doc types", async () => {
  const headers =
    typeof config.server === "object" ? config.server.headers : undefined;
  assert.equal(headers?.[CORS_HEADER], "*");
  assert.equal(headers?.[CSP_HEADER_NAME], CSP_HEADER);
  const entry = config.vite?.preview?.proxy?.["/"];
  assert.ok(typeof entry === "object" && entry.bypass, "preview proxy entry");
  for (const [url, type] of [
    ["/docs.md", MARKDOWN_TYPE],
    ["/docs/cli/serve.md", MARKDOWN_TYPE],
    ["/llms.txt", LLMS_TYPE],
    ["/llms.txt?ref=agent", LLMS_TYPE],
    ["/robots.txt", undefined],
    ["/docs/cli/serve/", undefined],
  ] as const) {
    const request = new IncomingMessage(new Socket());
    request.url = url;
    const response = new ServerResponse(request);
    // The bypass keeps the URL, so the preview serves the file, not a proxy.
    assert.equal(await entry.bypass(request, response, entry), url, url);
    assert.equal(response.getHeader("Content-Type"), type, url);
  }
});
