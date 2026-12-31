import fs from "node:fs/promises";
import path from "node:path";

import { expect } from "@playwright/test";
import { build } from "esbuild";

import { writeBrowserFile } from "../../packages/viewer/tests/browser_documents.js";
import { spawnServe } from "../../scripts/verification/serve-process.mjs";
import { repositoryRoot } from "../helpers/fixture.js";
import {
  counterRoute,
  descriptorRoute,
  liveDirectory,
  liveOrigin,
  serveLiveFiles,
} from "../helpers/live_serve.js";
import { shim } from "../helpers/mokly_serve.js";

import { test } from "./browser_test.js";

async function adapterScript() {
  const result = await build({
    stdin: {
      resolveDir: repositoryRoot,
      contents: `
        import { postMessageAdapter } from "./packages/frame/dist/adapters/post_message_adapter.js";
        window.mountTestView = async (origin, route) => {
          const url = new URL(route, origin);
          const adapter = postMessageAdapter({ frameOrigin: origin });
          const frame = document.createElement("iframe");
          const opening = adapter.opening(url, location.origin, { live: true });
          frame.title = "Isolated counter";
          frame.setAttribute("sandbox", opening.sandbox);
          frame.src = opening.src;
          const start = document.createElement("button");
          start.textContent = "Start test frame";
          start.disabled = true;
          const status = document.createElement("output");
          status.setAttribute("aria-label", "Live test state");
          document.body.prepend(start, status, frame);
          const mounted = await adapter.mount(frame, {
            url,
            usage: { status: "unavailable" },
            onEvent(event) {
              if (event.type === "live") status.textContent = event.state;
            },
          });
          start.addEventListener("click", () => {
            mounted.startLive().catch((error) => {
              status.textContent = error.code ?? "refused";
            });
          }, { once: true });
          start.disabled = false;
        };`,
    },
    bundle: true,
    format: "iife",
    platform: "browser",
    write: false,
    logLevel: "silent",
  });
  return result.outputFiles[0]!.text;
}

test("a live frame starts on Serve's second port without access to its parent or control routes", async ({
  page,
  allowBrowserError,
}, info) => {
  const root = info.outputPath("catalogue");
  for (const [file, text] of Object.entries(serveLiveFiles))
    await writeBrowserFile(root, file, text);
  await fs.symlink(
    path.join(repositoryRoot, "node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
  const server = await spawnServe(
    shim,
    ["--port", "0", "--no-watch", "--sidecars", "1"],
    { cwd: root },
  );
  try {
    const signal = AbortSignal.timeout(30_000);
    const main = await server.listening(signal);
    const origin = await liveOrigin(main, signal);
    const requests: string[] = [];
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (url.origin === origin && url.pathname.startsWith(liveDirectory))
        requests.push(url.pathname);
    });
    // The catalogue's home holds no frame, so only the test frame runs live.
    await page.goto(`${main}/`);
    await page.addScriptTag({ content: await adapterScript() });
    await page.evaluate(
      ({ origin, route }) => {
        const { mountTestView } = window as Window & {
          mountTestView?: (origin: string, route: string) => Promise<void>;
        };
        if (!mountTestView) throw new Error("The fixture adapter did not load");
        return mountTestView(origin, route);
      },
      { origin, route: counterRoute },
    );
    const frame = page.frameLocator('iframe[title="Isolated counter"]');
    await expect(frame.getByRole("button", { name: "Count: 0" })).toBeVisible();
    expect(requests).toEqual([]);
    await page.getByRole("button", { name: "Start test frame" }).click();
    await expect(
      page.getByRole("status", { name: "Live test state" }),
    ).toHaveText("ready");
    await frame.getByRole("button", { name: "Count: 0" }).click();
    const updated = frame.getByRole("button", { name: "Count: 1" });
    await expect(updated).toBeVisible();
    await expect
      .poll(() =>
        frame
          .getByRole("img", { name: "Imported mark" })
          .evaluate((image: HTMLImageElement) => image.naturalWidth),
      )
      .toBeGreaterThan(0);
    expect(requests).toContain(`${liveDirectory}/links.mobile.light.json`);
    const viewerPaths = [
      descriptorRoute,
      "/mokly-viewer/index.json",
      "/mokly-viewer/components/render",
    ];
    for (const endpoint of viewerPaths) {
      const url = new URL(endpoint, main).href;
      const escaped = url.replaceAll(".", "\\.");
      allowBrowserError({
        kind: "console",
        message: new RegExp(`${escaped}.*blocked by CORS policy`, "u"),
      });
      allowBrowserError({
        kind: "console",
        url: new RegExp(`^${escaped}$`, "u"),
        message: /net::ERR_FAILED/u,
      });
    }
    const boundaries = await updated.evaluate(
      async (_, { main, viewerPaths }) => {
        const blocked = async (read: () => unknown) => {
          try {
            await read();
            return false;
          } catch {
            return true;
          }
        };
        return {
          origin: location.origin,
          parentBlocked: await blocked(() => parent.document.title),
          readsBlocked: await Promise.all(
            viewerPaths.map((endpoint) =>
              blocked(() =>
                fetch(new URL(endpoint, main), {
                  method: endpoint.endsWith("/render") ? "POST" : "GET",
                }),
              ),
            ),
          ),
        };
      },
      { main, viewerPaths },
    );
    expect(boundaries).toEqual({
      origin,
      parentBlocked: true,
      readsBlocked: [true, true, true],
    });
    await page.screenshot({ path: info.outputPath("serve-live.png") });
  } finally {
    await page.close();
    expect((await server.stop()).code, server.stderr()).toBe(0);
  }
});
