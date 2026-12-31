import fs from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";
import { build } from "esbuild";

import { currentDocumentPath } from "@mokly/model";

import { writeBrowserFile } from "../../packages/viewer/tests/browser_documents.js";
import { repositoryRoot } from "../helpers/fixture.js";
import { serveStaticFiles } from "../helpers/static_server.js";

import { test } from "./browser_test.js";

const PROBE = "mokly-viewer/client/frame-probe.js";
const VIEW = currentDocumentPath("live-fixture/index.html");
const RUNTIME = currentDocumentPath("mokly.live/runtime.mjs");
const FORM_ACTION = "/live-form-target";

async function writeFrame(root: string) {
  await writeBrowserFile(
    root,
    PROBE,
    await fs.readFile(
      path.join(repositoryRoot, "packages/frame/dist/browser/frame-probe.js"),
    ),
  );
  const map = JSON.stringify({
    version: 1,
    module: `/${RUNTIME}`,
    data: { title: "Live form" },
  });
  await writeBrowserFile(
    root,
    VIEW,
    `<!doctype html>
    <html><head>
      <script src="/${PROBE}"></script>
      <meta http-equiv="Content-Security-Policy" content="form-action 'none'">
      <link rel="icon" href="data:,">
      <template data-mokly-live-map>${map}</template>
      <template data-mokly-frame-probe>{"ranges":[],"links":[]}</template>
    </head><body><h1 id="destination">Static view</h1></body></html>`,
  );
  await writeBrowserFile(
    root,
    RUNTIME,
    `
    export async function start({ data, failed }) {
      const original = Array.from(document.body.childNodes);
      document.body.innerHTML = \`
        <div style="height: 900px"></div>
        <h1 id="destination"></h1>
        <form method="post" action="${FORM_ACTION}"><button>Send</button></form>
        <p id="submit-result" role="status"></p>
        <p id="policy-result"></p>
        <button type="button" id="fail">Stop live form</button>
        <div style="height: 300px"></div>\`;
      document.querySelector("h1").textContent = data.title;
      document.querySelector("form").addEventListener("submit", () => {
        document.querySelector("#submit-result").textContent = "Submit event fired";
      });
      document.addEventListener("securitypolicyviolation", (event) => {
        if (event.effectiveDirective === "form-action")
          document.querySelector("#policy-result").textContent = "Form request blocked";
      });
      document.querySelector("#fail").addEventListener("click", () => {
        document.body.replaceChildren(...original);
        failed();
      });
    }
  `,
  );
}

async function writeHost(root: string, frameOrigin: string) {
  await build({
    entryPoints: ["packages/frame/dist/adapters/post_message_adapter.js"],
    absWorkingDir: repositoryRoot,
    outfile: path.join(root, "test-adapter.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    logLevel: "silent",
  });
  await writeBrowserFile(
    root,
    "index.html",
    `<!doctype html>
    <link rel="icon" href="data:,">
    <button disabled>Start live view</button>
    <p role="status">Loading frame</p>
    <script type="module">
      import { postMessageAdapter } from "/test-adapter.js";
      const frameOrigin = ${JSON.stringify(frameOrigin)};
      const url = new URL(${JSON.stringify(`/${VIEW}#destination`)}, frameOrigin);
      const adapter = postMessageAdapter({ frameOrigin });
      const frame = document.createElement("iframe");
      frame.title = "Preview";
      frame.width = 360;
      frame.height = 260;
      const { sandbox, src } = adapter.opening(url, location.origin, { live: true });
      frame.setAttribute("sandbox", sandbox);
      frame.src = src;
      document.body.append(frame);
      const status = document.querySelector("[role=status]");
      const mounted = await adapter.mount(frame, {
        url, usage: { status: "unavailable" },
        onEvent: (event) => {
          if (event.type === "live") status.textContent = event.state;
        },
      });
      status.textContent = "Frame mounted";
      const start = document.querySelector("button");
      start.disabled = false;
      start.addEventListener("click", () => mounted.startLive(), { once: true });
    </script>`,
  );
}

test("a cross-origin live frame runs its submit handler without sending a form request", async ({
  page,
  allowBrowserError,
}) => {
  const work = path.join(repositoryRoot, ".context");
  await fs.mkdir(work, { recursive: true });
  const root = await fs.mkdtemp(path.join(work, "live-frame-"));
  const cleanups: (() => Promise<void>)[] = [];
  try {
    await writeFrame(root);
    const frames = await serveStaticFiles(root);
    cleanups.push(frames.close);
    await writeHost(root, frames.url);
    const host = await serveStaticFiles(root);
    cleanups.push(host.close);
    allowBrowserError({
      kind: "console",
      message: /\/live-form-target.*form-action 'none'/s,
    });
    await page.goto(host.url);
    const frame = page.frameLocator('iframe[title="Preview"]');
    const status = page.getByRole("status");
    await expect(status).toHaveText("Frame mounted");
    await expect(
      frame.getByRole("heading", { name: "Static view" }),
    ).toBeVisible();
    expect(frames.requests).not.toContain(`/${RUNTIME}`);
    await page.getByRole("button", { name: "Start live view" }).click();
    await expect(status).toHaveText("ready");
    await expect(
      frame.getByRole("heading", { name: "Live form" }),
    ).toBeInViewport();
    await frame.getByRole("button", { name: "Send" }).click();
    await expect(frame.getByRole("status")).toHaveText("Submit event fired");
    await expect(frame.getByText("Form request blocked")).toBeVisible();
    expect(frames.requests).not.toContain(FORM_ACTION);
    await frame.getByRole("button", { name: "Stop live form" }).click();
    await expect(status).toHaveText("failed");
    await expect(
      frame.getByRole("heading", { name: "Static view" }),
    ).toBeVisible();
  } finally {
    await Promise.all(cleanups.map((close) => close()));
    await fs.rm(root, { recursive: true, force: true });
  }
});
