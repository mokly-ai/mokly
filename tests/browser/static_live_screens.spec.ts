import fs from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";
import { build } from "esbuild";

import { currentDocumentPath } from "@mokly/model";

import { writeBrowserFile } from "../../packages/viewer/tests/browser_documents.js";
import { runCaptured } from "../../scripts/verification/process.mjs";
import { repositoryRoot } from "../helpers/fixture.js";
import { shim } from "../helpers/mokly_serve.js";
import { serveStaticFiles } from "../helpers/static_server.js";

import { test } from "./browser_test.js";

const screens = ["demo/counter", "demo/panel/saved", "demo/failed"] as const;

async function buildCatalogue(root: string) {
  await fs.symlink(
    path.join(repositoryRoot, "node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
  await writeBrowserFile(
    root,
    "mokly.config.json",
    JSON.stringify({
      roots: [{ dir: "specs" }],
      colorSchemes: ["light", "dark"],
    }),
  );
  await writeBrowserFile(
    root,
    "specs/demo/counter.mockup.tsx",
    `import React, { useState } from "react";
    import { defineScreen, MockLink } from "@mokly/mokly";
    export default defineScreen({
      path: "demo/counter",
      title: "Counter",
      description: "",
      render() {
        const [count, setCount] = useState(0);
        const [submitted, setSubmitted] = useState(false);
        return <main>
          <button onClick={() => setCount(count + 1)}>Count: {count}</button>
          {count > 0 && <MockLink to="./panel/saved">Show saved panel</MockLink>}
          <form method="post" action="/live-form-target" onSubmit={() => setSubmitted(true)}>
            <button>Send</button>
          </form>
          {submitted && <p>Submit event fired</p>}
        </main>;
      },
    });`,
  );
  await writeBrowserFile(
    root,
    "specs/demo/panel.mockup.tsx",
    `import React, { useState } from "react";
    import { defineComponent } from "@mokly/mokly";
    export default defineComponent({
      path: "demo/panel",
      title: "Panel",
      description: "",
      propSchema: {
        type: "object", additionalProperties: false,
        properties: { label: { type: "string" } }, required: ["label"],
      },
      props: { label: "Default" },
      slots: ["children"],
      variants: [{ slug: "saved", title: "Saved", props: { label: "Saved" },
        slots: { children: <strong>Saved slot</strong> } }],
      render({ label, children }) {
        const [open, setOpen] = useState(false);
        return <main>
          <button onClick={() => setOpen(!open)}>{label} panel</button>
          {open && children}
        </main>;
      },
    });`,
  );
  await writeBrowserFile(
    root,
    "specs/demo/failed.mockup.tsx",
    `import React from "react";
    import { defineScreen } from "@mokly/mokly";
    export default defineScreen({
      path: "demo/failed",
      title: "Failed",
      description: "",
      render() {
        if (typeof window !== "undefined") throw new Error("Browser-only failure");
        return <h1>Static fallback</h1>;
      },
    });`,
  );
  const built = await runCaptured(
    process.execPath,
    [shim, "build", "--no-changes", "--strict", "--out", "output"],
    { cwd: root },
  );
  expect(built.exitCode, built.stderr).toBe(0);
  return path.join(root, "output");
}

async function writeHost(root: string, frameOrigin: string) {
  await build({
    entryPoints: ["packages/frame/dist/adapters/post_message_adapter.js"],
    absWorkingDir: repositoryRoot,
    outfile: path.join(root, "adapter.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    logLevel: "silent",
  });
  const views = screens.map(
    (screen) => `/${currentDocumentPath(`${screen}/index.desktop.dark.html`)}`,
  );
  await writeBrowserFile(
    root,
    "index.html",
    `<!doctype html>
    <link rel="icon" href="data:,">
    <script type="module">
      import { postMessageAdapter } from "/adapter.js";
      const frameOrigin = ${JSON.stringify(frameOrigin)};
      const adapter = postMessageAdapter({ frameOrigin });
      async function mount(route, title) {
        const view = document.createElement("section");
        const frame = document.createElement("iframe");
        const start = document.createElement("button");
        const status = document.createElement("output");
        const url = new URL(route, frameOrigin);
        const { sandbox, src } = adapter.opening(url, location.origin, { live: true });
        frame.title = title;
        frame.setAttribute("sandbox", sandbox);
        frame.src = src;
        start.disabled = true;
        start.textContent = "Start " + title;
        status.setAttribute("aria-label", title + " status");
        view.append(start, status, frame);
        document.body.append(view);
        const mounted = await adapter.mount(frame, {
          url, usage: { status: "unavailable" },
          onEvent: (event) => {
            if (event.type === "live") status.textContent = event.state;
          },
        });
        start.addEventListener("click", async () => {
          try { await mounted.startLive(); }
          catch (error) { status.textContent = error.code ?? "refused"; }
        }, { once: true });
        start.disabled = false;
      }
      ${JSON.stringify(views)}.forEach((route, index) =>
        mount(route, ["counter", "panel", "fallback"][index]));
    </script>`,
  );
}

test("a plain static host starts a screen and saved slots and keeps a failed view static", async ({
  page,
  allowBrowserError,
}, info) => {
  const root = info.outputPath("catalogue");
  const hostRoot = info.outputPath("host");
  await fs.mkdir(root, { recursive: true });
  const output = await buildCatalogue(root);
  const frames = await serveStaticFiles(output);
  try {
    await writeHost(hostRoot, frames.url);
    const host = await serveStaticFiles(hostRoot);
    try {
      allowBrowserError({
        kind: "console",
        message: /\/live-form-target.*form-action 'none'/s,
      });
      await page.goto(host.url);
      const counter = page.frameLocator('iframe[title="counter"]');
      const panel = page.frameLocator('iframe[title="panel"]');
      const fallback = page.frameLocator('iframe[title="fallback"]');
      await expect(
        counter.getByRole("button", { name: "Count: 0" }),
      ).toBeVisible();
      await expect(
        panel.getByRole("button", { name: "Saved panel" }),
      ).toBeVisible();
      await expect(
        fallback.getByRole("heading", { name: "Static fallback" }),
      ).toBeVisible();
      const liveDirectory = `/${currentDocumentPath("mokly.live/")}`;
      expect(
        frames.requests.filter((url) => url.startsWith(liveDirectory)),
      ).toEqual([]);

      await page.getByRole("button", { name: "Start counter" }).click();
      await expect(
        page.getByRole("status", { name: "counter status" }),
      ).toHaveText("ready");
      await counter.getByRole("button", { name: "Count: 0" }).click();
      await expect(
        counter.getByRole("button", { name: "Count: 1" }),
      ).toBeVisible();
      await expect(
        counter.getByRole("link", { name: "Show saved panel" }),
      ).toHaveAttribute("href", "../panel/saved/index.desktop.dark.html");
      await counter.getByRole("button", { name: "Send" }).click();
      await expect(counter.getByText("Submit event fired")).toBeVisible();
      expect(frames.requests).not.toContain("/live-form-target");

      await page.getByRole("button", { name: "Start panel" }).click();
      await expect(
        page.getByRole("status", { name: "panel status" }),
      ).toHaveText("ready");
      await panel.getByRole("button", { name: "Saved panel" }).click();
      await expect(panel.getByText("Saved slot")).toBeVisible();

      await page.getByRole("button", { name: "Start fallback" }).click();
      await expect(
        page.getByRole("status", { name: "fallback status" }),
      ).toHaveText("failed");
      await expect(
        fallback.getByRole("heading", { name: "Static fallback" }),
      ).toBeVisible();
    } finally {
      await host.close();
    }
  } finally {
    await frames.close();
  }
});
