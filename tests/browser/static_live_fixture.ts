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

export async function liveCatalogue(
  root: string,
  hostRoot: string,
  views: Readonly<Record<string, string>>,
  sidecars?: number,
) {
  await fs.symlink(
    path.join(repositoryRoot, "node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
  const built = await runCaptured(
    process.execPath,
    [
      shim,
      "build",
      "--no-changes",
      "--strict",
      "--out",
      "output",
      ...(sidecars === undefined ? [] : [`--sidecars=${sidecars}`]),
    ],
    { cwd: root },
  );
  expect(built.exitCode, built.stderr).toBe(0);
  expect(built.stderr).not.toMatch(/(?:view stays|views stay) static/u);
  const frames = await serveStaticFiles(path.join(root, "output"));
  try {
    await writeHost(hostRoot, frames.url, views);
    const host = await serveStaticFiles(hostRoot);
    return {
      url: host.url,
      requests: frames.requests,
      async close() {
        try {
          await host.close();
        } finally {
          await frames.close();
        }
      },
    };
  } catch (error) {
    await frames.close();
    throw error;
  }
}

async function writeHost(
  root: string,
  frameOrigin: string,
  views: Readonly<Record<string, string>>,
) {
  await build({
    entryPoints: ["packages/frame/dist/adapters/post_message_adapter.js"],
    absWorkingDir: repositoryRoot,
    outfile: path.join(root, "adapter.js"),
    bundle: true,
    format: "esm",
    platform: "browser",
    logLevel: "silent",
  });
  const routes = Object.entries(views).map(([title, view]) => [
    title,
    `/${currentDocumentPath(view)}`,
  ]);
  await writeBrowserFile(
    root,
    "index.html",
    `<!doctype html>
    <link rel="icon" href="data:,">
    <script type="module">
      import { postMessageAdapter } from "/adapter.js";
      const frameOrigin = ${JSON.stringify(frameOrigin)};
      const adapter = postMessageAdapter({ frameOrigin });
      async function mount(title, route) {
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
      ${JSON.stringify(routes)}.forEach(([title, route]) => mount(title, route));
    </script>`,
  );
}
