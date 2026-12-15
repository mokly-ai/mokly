import fs from "node:fs/promises";
import path from "node:path";

import { expect, type APIRequestContext, type Page } from "@playwright/test";

import type { CatalogueReadModel } from "@mokly/viewer";

import { readCatalogueIndex } from "../../packages/viewer/src/catalogue/index_reader.js";

import { PANE_DOCUMENT_URL } from "./comparison_frames.js";
import { staticRequests } from "./static_delivery_assertions.js";

/** Read metadata outside the browser's request recorder. */
export async function deliveryIndex(
  request: APIRequestContext,
  origin: string,
) {
  const response = await request.get(`${origin}/mokly-viewer/index.json`);
  expect(response.ok()).toBe(true);
  const index: CatalogueReadModel = readCatalogueIndex(await response.json());
  expect(index.comparisonUrl).not.toBeNull();
  return { index, generation: new URL(index.comparisonUrl!, origin).href };
}

/**
 * Observe real requests, including renewals, without replacing any response.
 * `missing` lists the URLs that a spec removed from the copy on purpose.
 */
export function deliveryRequests(page: Page, missing: readonly string[] = []) {
  const traffic = staticRequests(page, missing);
  const heads: string[] = [];
  const paneDocuments: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "HEAD") heads.push(request.url());
    if (
      request.resourceType() === "fetch" &&
      PANE_DOCUMENT_URL.test(request.url())
    )
      paneDocuments.push(request.url());
  });
  return {
    urls: traffic.urls,
    paneDocuments,
    assert() {
      traffic.assert();
      expect(heads, "copied generations never renew").toEqual([]);
    },
  };
}

/** The exact-file host must return the bytes retained in the copied artifact. */
export async function copiedBytes(
  request: APIRequestContext,
  directory: string,
  address: string,
) {
  const url = new URL(address);
  expect(url.search).toBe("");
  const bytes = await fs.readFile(path.join(directory, url.pathname));
  const response = await request.get(address);
  expect(response.ok()).toBe(true);
  expect(await response.body()).toEqual(bytes);
  return bytes;
}
