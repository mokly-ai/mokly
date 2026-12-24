import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import config from "../astro.config.mjs";
import { sitePath } from "../src/workspace.js";

const CORS_HEADER = "Access-Control-Allow-Origin";
const CSP_HEADER_NAME = "Content-Security-Policy";
const CSP_HEADER =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";

function pagesRules(): readonly string[] {
  return readFileSync(sitePath("public", "_headers"), "utf8")
    .trimEnd()
    .split("\n\n");
}

test("Cloudflare Pages lets any origin read the public static files", () => {
  assert.equal(
    pagesRules()[0],
    `/*\n  ${CORS_HEADER}: *\n  Content-Security-Policy: ${CSP_HEADER}`,
  );
});

test("Cloudflare Pages varies copied pages by Accept and declares the copy types", () => {
  const markdown = "Content-Type: text/markdown; charset=utf-8";
  assert.deepEqual(pagesRules().slice(1), [
    "/docs/*\n  Vary: Accept",
    `/docs/*.md\n  ${markdown}`,
    "/docs/*.txt\n  Content-Type: text/plain; charset=utf-8",
    "/\n  Vary: Accept",
    `/index.md\n  ${markdown}\n  Vary: Accept`,
    "/pricing/\n  Vary: Accept",
    `/pricing/index.md\n  ${markdown}\n  Vary: Accept`,
  ]);
});

test("local Astro preview serves the same public-resource header", () => {
  const headers =
    typeof config.server === "object" ? config.server.headers : undefined;
  assert.equal(headers?.[CORS_HEADER], "*");
  assert.equal(headers?.[CSP_HEADER_NAME], CSP_HEADER);
});
