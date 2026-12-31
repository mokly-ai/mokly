/**
 * Live screens in Browse: in Serve, a screen's frame runs live on the live
 * port, and in a viewer on another origin than a static build, it runs live
 * through `postMessageAdapter`. Inspect shows the static document, a return
 * to Browse starts a new live document, and a screen whose live render fails
 * shows its static document.
 */

import fs from "node:fs/promises";
import path from "node:path";

import { expect, type Page } from "@playwright/test";
import { build } from "esbuild";

import { writeBrowserFile } from "../../packages/viewer/tests/browser_documents.js";
import { runCaptured } from "../../scripts/verification/process.mjs";
import { spawnServe } from "../../scripts/verification/serve-process.mjs";
import { repositoryRoot } from "../helpers/fixture.js";
import { liveOrigin } from "../helpers/live_serve.js";
import { shim } from "../helpers/mokly_serve.js";
import { serveStaticFiles } from "../helpers/static_server.js";

import { test } from "./browser_test.js";

const LIVE_SANDBOX = "allow-same-origin allow-scripts allow-forms";

const files = {
  "mokly.config.json": JSON.stringify({ roots: [{ dir: "specs" }] }),
  "specs/demo/counter.mockup.tsx": `import React, { useState } from "react";
    import { defineScreen } from "@mokly/mokly";
    export const counter = defineScreen({
      path: "demo/counter", title: "Counter", description: "",
      render() {
        const [count, setCount] = useState(0);
        const [submitted, setSubmitted] = useState(false);
        return <main>
          <button onClick={() => setCount(count + 1)}>Count: {count}</button>
          <form method="post" action="/live-form-target"
            onSubmit={() => setSubmitted(true)}><button>Send</button></form>
          {submitted && <p>Submit event fired</p>}
        </main>;
      },
    });
    export const failed = defineScreen({
      path: "demo/failed", title: "Failed", description: "",
      render() {
        if (typeof window !== "undefined") throw new Error("Browser-only failure");
        return <h1>Static fallback</h1>;
      },
    });`,
};

/** Write the catalogue at `root`, with the workspace packages. */
async function writeCatalogue(root: string) {
  for (const [file, text] of Object.entries(files))
    await writeBrowserFile(root, file, text);
  await fs.symlink(
    path.join(repositoryRoot, "node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
}

/** The desktop light frame of the stage. */
const stageFrame = (page: Page) =>
  page.locator('[data-mokly-stage] iframe[data-workspace-frame="desktop"]');

/** The origin and the sandbox of the stage frame. */
async function frameState(page: Page) {
  return stageFrame(page).evaluate((frame: HTMLIFrameElement) => ({
    origin: new URL(frame.src, location.href).origin,
    sandbox: frame.getAttribute("sandbox"),
  }));
}

/** Check that the stage frame runs live on `origin`: state and forms work. */
async function expectLive(page: Page, origin: string) {
  await expect
    .poll(() => frameState(page), { timeout: 20_000 })
    .toEqual({ origin, sandbox: LIVE_SANDBOX });
  const frame = page.frameLocator(
    '[data-mokly-stage] iframe[data-workspace-frame="desktop"]',
  );
  const button = frame.getByRole("button", { name: "Count: 0" });
  // The live runtime renders into the page once the shell starts it.
  await expect
    .poll(() =>
      button.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactFiber")),
      ),
    )
    .toBe(true);
  await button.click();
  await expect(frame.getByRole("button", { name: "Count: 1" })).toBeVisible();
  await frame.getByRole("button", { name: "Send" }).click();
  await expect(frame.getByText("Submit event fired")).toBeVisible();
}

/**
 * Check that Inspect shows the static document in `documents`, that Browse
 * runs it live again, and that a failed screen shows its static document.
 */
async function expectTabsAndFallback(
  page: Page,
  live: string,
  documents: { origin: string; sandbox: string },
) {
  await page.getByRole("tab", { name: "Inspect" }).click();
  await expect.poll(() => frameState(page)).toEqual(documents);
  await page.getByRole("tab", { name: "Browse" }).click();
  await expectLive(page, live);
  await page.getByRole("link", { name: "Failed" }).click();
  await expect.poll(() => frameState(page)).toEqual(documents);
  await expect(
    page
      .frameLocator('[data-mokly-stage] iframe[data-workspace-frame="desktop"]')
      .getByRole("heading", { name: "Static fallback" }),
  ).toBeVisible();
}

test("Serve's Browse runs a screen live on the live port, and Inspect and a failed screen stay static", async ({
  page,
  allowBrowserError,
}, info) => {
  const root = info.outputPath("catalogue");
  await writeCatalogue(root);
  const server = await spawnServe(
    shim,
    ["--port", "0", "--no-watch", "--sidecars", "1"],
    { cwd: root },
  );
  try {
    const signal = AbortSignal.timeout(30_000);
    const main = await server.listening(signal);
    const origin = await liveOrigin(main, signal);
    allowBrowserError({
      kind: "console",
      message: /\/live-form-target.*form-action 'none'/su,
    });
    await page.goto(`${main}/view/demo/counter/?viewport=desktop`);
    await expectLive(page, origin);
    await expectTabsAndFallback(page, origin, {
      origin: main,
      sandbox: "allow-same-origin",
    });
  } finally {
    await page.close();
    expect((await server.stop()).code, server.stderr()).toBe(0);
  }
});

test("a viewer on another origin than a static build runs a screen live, and Inspect and a failed screen stay static", async ({
  page,
  allowBrowserError,
}, info) => {
  const root = info.outputPath("catalogue");
  const hostRoot = info.outputPath("host");
  await writeCatalogue(root);
  const built = await runCaptured(
    process.execPath,
    [shim, "build", "--no-changes", "--out", "output"],
    { cwd: root },
  );
  expect(built.exitCode, built.stderr).toBe(0);
  await fs.mkdir(hostRoot, { recursive: true });
  const host = await serveStaticFiles(hostRoot);
  const frames = await serveStaticFiles(path.join(root, "output"), {
    allowedOrigin: host.url,
  });
  try {
    const frameOrigin = new URL(frames.url).origin;
    await build({
      entryPoints: [
        path.join(
          repositoryRoot,
          "tests/browser/browse_live_screens_entry.tsx",
        ),
      ],
      outfile: path.join(hostRoot, "viewer.js"),
      bundle: true,
      format: "esm",
      platform: "browser",
      target: "es2023",
      logLevel: "silent",
    });
    await fs.copyFile(
      path.join(repositoryRoot, "packages/viewer/dist/styles.css"),
      path.join(hostRoot, "viewer.css"),
    );
    await fs.cp(
      path.join(repositoryRoot, "packages/viewer/dist/assets"),
      path.join(hostRoot, "assets"),
      { recursive: true },
    );
    await writeBrowserFile(
      hostRoot,
      "index.html",
      `<!doctype html><link rel="icon" href="data:,">
      <link rel="stylesheet" href="/viewer.css">
      <script>window.frameOrigin = ${JSON.stringify(frameOrigin)};</script>
      <div id="viewer" style="height: 100vh"></div>
      <script type="module" src="/viewer.js"></script>`,
    );
    allowBrowserError({
      kind: "console",
      message: /\/live-form-target.*form-action 'none'/su,
    });
    await page.goto(host.url);
    await expectLive(page, frameOrigin);
    await expectTabsAndFallback(page, frameOrigin, {
      origin: frameOrigin,
      sandbox: "allow-same-origin allow-scripts",
    });
    expect(frames.requests).not.toContain("/live-form-target");
  } finally {
    await page.close();
    await frames.close();
    await host.close();
  }
});
