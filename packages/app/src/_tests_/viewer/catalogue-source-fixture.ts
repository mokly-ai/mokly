import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import type { CatalogueTransport } from "../../viewer/catalogue-source.web";
import { repositoryRoot } from "../root";

const fixtures = repositoryRoot + "/docs/protocol/fixtures/";
export const indexFile: unknown = JSON.parse(
  readFileSync(fixtures + "catalogue.json", "utf8"),
);
export const root = new URL("https://p-publication.example/");

/** A copy of one fixture object with some fields replaced. */
export function withFields(
  value: unknown,
  fields: Record<string, unknown>,
): object {
  assert.ok(typeof value === "object" && value !== null);
  return { ...value, ...fields };
}

export function response(url: string, status: number, body: unknown) {
  const value = new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
  Object.defineProperty(value, "url", { value: url });
  return value;
}

/**
 * The publication host: one body per path, and the statuses a path answers
 * before it answers its body, in order.
 */
export function host(
  files: Record<string, unknown>,
  refusals: Record<string, number[]> = {},
) {
  const calls: Array<{ path: string; credentials?: RequestCredentials }> = [];
  const transport: CatalogueTransport = async (url, init) => {
    calls.push({ path: url.pathname, credentials: init.credentials });
    const refused = refusals[url.pathname]?.shift();
    if (refused !== undefined) return response(url.href, refused, {});
    return response(url.href, 200, files[url.pathname]);
  };
  return { calls, transport };
}
