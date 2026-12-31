import assert from "node:assert/strict";
import { once } from "node:events";
import fs from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";

import type { LiveLinkTable } from "../../packages/mokly/src/generated/sidecar/LiveLinkTable.js";
import type { LiveRenderData } from "../../packages/mokly/src/generated/sidecar/LiveRenderData.js";
import type { RenderResult } from "../../packages/mokly/src/generated/sidecar/RenderResult.js";
import { compiledPart, liveFixture, scene } from "../helpers/live_bundle.js";
import { sidecarFixture } from "../helpers/sidecar.js";

const root = "/static/mokly-generated/";
const documentRoute = `${root}group/scene/wide/index.mobile.dark.html`;
const assetRoute = "assets/live/monitor.svg";
const entry = { path: "group/scene/wide", title: "Wide scene" };
const targetHref = "../../target/index.mobile.html";
const staticHref = `${targetHref}#Anchor`;
const tableName = "links.mobile.dark.json";
const table: LiveLinkTable = {
  version: 1,
  routes: { "group/target": "group/target/index.mobile.html" },
};

export async function liveHost(initialFailure = false) {
  const cleanup: Array<() => void> = [];
  const view: LiveRenderData = {
    entry,
    props: { label: "Saved props", initialFailure },
    viewport: "mobile",
    colorScheme: "dark",
    variant: "wide",
    linkBase: "group",
    linkTable: `../../../mokly.live/${tableName}`,
  };
  const { files, module, fragment } = await (async () => {
    try {
      const { compile, sidecar, generation } = await liveFixture({
        after: (fn) => cleanup.push(fn),
      });
      const { html } = await sidecar.call<RenderResult>("renderComponent", {
        ...view,
        props: { label: "Saved props" },
        handle: scene,
        generation,
        slots: { footer: { kind: "saved", handle: `${scene}:slot:0:footer` } },
        ignoreScope: "enabled",
      });
      const result = compiledPart((await compile([0])).parts[0]);
      const module = result.modules[scene];
      assert.ok(module);
      await sidecar.call("shutdown");
      return { files: result.files, fragment: html, module };
    } finally {
      for (const fn of cleanup) fn();
    }
  })();
  const match = /<article class="([^"]+)"/u.exec(fragment);
  assert.ok(match);
  const className = match[1]!;
  const assetUrl = `../../../${assetRoute}?scale=2#icon`;
  const content = fragment.replaceAll(
    "mokly-asset:[live/monitor.svg]?scale=2#icon",
    assetUrl,
  );
  assert.notEqual(content, fragment);
  const fileText = new Map(
    files.map(({ name, text }) => [`${root}mokly.live/${name}`, text]),
  );
  const liveMap = JSON.stringify({
    version: 1,
    module: `${root}mokly.live/${module}`,
    data: view,
  }).replaceAll("<", "\\u003c");
  const svg = await fs.readFile(path.join(sidecarFixture, "live/monitor.svg"));
  const server = createServer((request, reply) => {
    const url = new URL(request.url ?? "/", "http://example.test");
    const file = fileText.get(url.pathname);
    if (file !== undefined) {
      reply.writeHead(200, { "Content-Type": "text/javascript" }).end(file);
    } else if (url.pathname === `${root}mokly.live/${tableName}`) {
      reply
        .writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify(table));
    } else if (url.pathname === `${root}${assetRoute}`) {
      reply.writeHead(200, { "Content-Type": "image/svg+xml" }).end(svg);
    } else if (url.pathname === documentRoute) {
      reply.writeHead(200, { "Content-Type": "text/html" }).end(`<!doctype html>
        <html><head><title>Static frame title</title>
        <style>
          .scene-scoped { color: purple }
          body > main { border-top: 1px solid rgb(12, 34, 56) }
        </style>
        <template data-mokly-live-map>${liveMap}</template>
        <template data-mokly-frame-probe>{"ranges":[],"links":[{"screenPath":"group/target","fragment":"Anchor","target":{"kind":"blank"}}]}</template>
        </head>
        <body>${content}<button id="start">Start</button><button id="release">Release</button>
        <a id="static-link" href="${staticHref}" target="_blank" data-mokly-link="group/target#Anchor"
           data-mokly-target="_blank" data-mokly-frame-probe-link="0">Static target</a>
        <script>
          const initial = document.getElementById("start");
          const initialMain = document.querySelector("main");
          const flags = document.documentElement.dataset;
          let replacements = 0;
          let liveMain;
          const paint = () => requestAnimationFrame(() => {
            if (!document.querySelector("main")) flags.emptyBody = "yes";
            flags.painted = flags.state;
          });
          new MutationObserver((records) => {
            if (records.some((record) => [...record.removedNodes].includes(initialMain)))
              flags.staticRemoved = "yes";
            const main = document.querySelector("main");
            if (main && main !== initialMain && main !== liveMain) {
              liveMain = main;
              flags.replacements = ++replacements;
            }
            paint();
          }).observe(document.body, { childList: true });
          initial.addEventListener("click", async () => {
            const original = [...document.body.childNodes];
            if (${!initialFailure}) {
              window.liveFixtureGate = new Promise((release) =>
                document.getElementById("release").addEventListener("click", release));
              window.addEventListener("live-fixture-suspended", () => flags.state = "pending", { once: true });
            }
            const restore = () => {
              flags.state = "failed";
              flags.original = String(original.length === document.body.childNodes.length &&
                original.every((node, index) => node === document.body.childNodes[index]));
              paint();
            };
            try {
              const map = JSON.parse(document.querySelector("head > template[data-mokly-live-map]").content.textContent);
              const { start } = await import(map.module);
              await start({ data: map.data, failed: restore });
              flags.state = "ready";
              paint();
            } catch (error) {
              flags.error = String(error);
              restore();
            }
          }, { once: true });
        </script></body></html>`);
    } else reply.writeHead(404).end();
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return {
    className,
    assetUrl,
    url: `http://127.0.0.1:${address.port}${documentRoute}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  };
}
