/**
 * Serve the host page of `source_change_entry.tsx` on the origin of a Serve
 * catalogue, through the page's routes, so the viewer, its frames and the
 * live reads share one origin with no other server.
 */

import path from "node:path";

import type { Page } from "@playwright/test";
import { build } from "esbuild";

import { repositoryRoot } from "../helpers/fixture.js";

const viewerDist = path.join(repositoryRoot, "packages/viewer/dist");

/**
 * Route `/source-change.html` of `url` to the host page of `entry`, a file
 * of this folder; return its URL.
 */
export async function routeSourceChangeHost(
  page: Page,
  url: string,
  entry = "source_change_entry.tsx",
): Promise<string> {
  const bundle = await build({
    entryPoints: [path.join(repositoryRoot, "tests/browser", entry)],
    bundle: true,
    format: "esm",
    platform: "browser",
    target: "es2023",
    logLevel: "silent",
    write: false,
  });
  const script = bundle.outputFiles[0]!.contents;
  await page.route(`${url}/source-change.html`, (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><link rel="icon" href="data:,"><link rel="stylesheet" href="/source-change/styles.css"><body><script type="module" src="/source-change/viewer.js"></script></body>',
    }),
  );
  await page.route(`${url}/source-change/viewer.js`, (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: Buffer.from(script),
    }),
  );
  await page.route(`${url}/source-change/styles.css`, (route) =>
    route.fulfill({ path: path.join(viewerDist, "styles.css") }),
  );
  await page.route(`${url}/source-change/assets/**`, (route) =>
    route.fulfill({
      path: path.join(
        viewerDist,
        decodeURIComponent(new URL(route.request().url()).pathname).replace(
          /^\/source-change\//u,
          "",
        ),
      ),
    }),
  );
  return `${url}/source-change.html`;
}

/**
 * Start to give the host's viewer the live or the stored screens of the
 * catalogue. The page function does not return the host's promise, so the
 * spec waits for the result on the page.
 */
export async function showSource(
  page: Page,
  kind: "live" | "stored",
): Promise<void> {
  await page.evaluate((kind) => {
    const host = window as unknown as {
      showSource(kind: "live" | "stored"): Promise<void>;
    };
    void host.showSource(kind);
  }, kind);
}
