import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import path from "node:path";

import type { BundleLiveResult } from "../../packages/mokly/src/generated/sidecar/BundleLiveResult.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { LiveLinkTable } from "../../packages/mokly/src/generated/sidecar/LiveLinkTable.js";
import type { LiveRenderData } from "../../packages/mokly/src/generated/sidecar/LiveRenderData.js";
import type { RenderStoryResult } from "../../packages/mokly/src/generated/sidecar/RenderStoryResult.js";
import type { ViteCssResult } from "../../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import {
  liveStoryProject,
  logo,
  logoFile,
  previewCss,
  previewStyleFile,
  storyFile,
  storyProps,
  styleFile,
  targetFile,
} from "../fixtures/live_story_project.js";
import type { LiveStorySetup } from "../fixtures/live_story_project.js";
import { compiledPart } from "../helpers/live_bundle.js";
import { installBindings, startSidecar } from "../helpers/sidecar.js";

const generated = "/static/mokly-generated/";
const href = "../target/index.mobile.html";
const storyHandle = `${storyFile}#default`;
const tableName = "links.mobile.dark.json";
const table: LiveLinkTable = {
  version: 1,
  routes: { target: "target/index.mobile.html" },
};

export async function liveStoryHost(setup: LiveStorySetup) {
  const cleanup: Array<() => void | Promise<void>> = [];
  try {
    const context = {
      after: (fn: () => void | Promise<void>) => cleanup.push(fn),
    };
    const { root, params } = await liveStoryProject(context, setup);
    const sidecar = startSidecar(context, root);
    await sidecar.call("hello");
    const {
      generation,
      compiled,
      modules: graph,
    } = await sidecar.call<BundleResult>("bundle", params);
    assert.ok(
      graph
        .find(({ path }) => path === ".storybook/preview.tsx")
        ?.imports.includes(previewStyleFile),
    );
    const css = params.vite
      ? await sidecar.call<ViteCssResult>("transformViteCss", {
          setup: { ...params, entryFiles: [], storiesFiles: [] },
          stylesheet: styleFile,
          file: path.join(root, styleFile),
        })
      : {
          classMap: { "card-panel": "scoped-panel" },
          namedExports: {},
          text: ".scoped-panel { color: rgb(23, 45, 67) }",
        };
    const restored = startSidecar(context, root);
    await restored.call("hello");
    await restored.call("restoreGeneration", {
      generation,
      params,
      compiled,
      modules: graph,
    });
    for (const worker of [sidecar, restored]) {
      await worker.call("cssModules", {
        generation,
        classMaps: { [styleFile]: css.classMap },
        namedExports: { [styleFile]: css.namedExports },
      });
      await installBindings(worker, generation, {
        [storyHandle]: { path: "card", title: "Card" },
        [`${targetFile}#Target`]: { path: "target", title: "Target" },
      });
    }
    const { parts } = await restored.call<BundleLiveResult>("bundleLive", {
      generation,
      parts: [0],
    });
    const { files, modules, unavailable } = compiledPart(parts[0]);
    assert.deepEqual(unavailable, {});
    assert.deepEqual(Object.keys(modules).sort(), [
      storyHandle,
      `${targetFile}#Target`,
    ]);
    for (const { name, text } of files) {
      assert.match(name, /^(view|chunk)-[a-z0-9-]+\.js$/iu);
      assert.ok(!text.includes(root.replaceAll("\\", "/")), name);
      assert.ok(
        !text.includes(path.resolve("node_modules").replaceAll("\\", "/")),
        name,
      );
      assert.doesNotMatch(
        text,
        /sourceMappingURL|__vite-browser-external|["']node:[^"']+["']|excluded-story-sentinel/u,
      );
    }
    const module = modules[storyHandle];
    assert.ok(module);
    const documents = new Map<string, string>();
    for (const variant of [undefined, "Broken"]) {
      const view: LiveRenderData = {
        entry: { path: variant ? "card/broken" : "card", title: "Card" },
        viewport: "mobile",
        colorScheme: "dark",
        props: storyProps,
        ...(variant && { variant }),
        linkBase: "",
        linkTable: `../mokly.live/${tableName}`,
      };
      const rendered = await sidecar.call<RenderStoryResult>("renderStory", {
        ...view,
        generation,
        storyId: `${storyFile}#${variant ?? "Primary"}`,
      });
      assert.ok("html" in rendered, JSON.stringify(rendered));
      const markup = rendered.html.replaceAll(
        `mokly-asset:[${logoFile}]`,
        `../assets/${logoFile}`,
      );
      documents.set(
        `${generated}${variant ? "broken" : "card"}/index.html`,
        documentText(
          [css.text, previewCss, ...rendered.styles.map(({ css }) => css)].join(
            "\n",
          ),
          markup,
          JSON.stringify(view).replaceAll("<", "\\u003c"),
          module,
        ),
      );
    }
    await restored.call("shutdown");
    await sidecar.call("shutdown");
    const chunks = new Map(
      files.map(({ name, text }) => [`${generated}mokly.live/${name}`, text]),
    );
    const server = createServer((req, res) => {
      const url = req.url ?? "/";
      const chunk = chunks.get(url);
      const html = documents.get(url);
      if (chunk)
        res.writeHead(200, { "Content-Type": "text/javascript" }).end(chunk);
      else if (url === `${generated}mokly.live/${tableName}`)
        res
          .writeHead(200, { "Content-Type": "application/json" })
          .end(JSON.stringify(table));
      else if (html)
        res.writeHead(200, { "Content-Type": "text/html" }).end(html);
      else if (url === `${generated}assets/${logoFile}`)
        res.writeHead(200, { "Content-Type": "image/svg+xml" }).end(logo);
      else if (url === "/after")
        res.writeHead(200, { "Content-Type": "text/html" }).end("After");
      else res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address !== "string");
    const origin = `http://127.0.0.1:${address.port}`;
    return {
      primary: `${origin}${generated}card/index.html`,
      broken: `${origin}${generated}broken/index.html`,
      after: `${origin}/after`,
      href,
      close: () =>
        new Promise<void>((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
          server.closeAllConnections();
        }),
    };
  } finally {
    for (const fn of cleanup.reverse()) await fn();
  }
}

function documentText(
  css: string,
  fragment: string,
  data: string,
  module: string,
): string {
  return `<!doctype html><html><head><style>${css}</style></head><body>${fragment}
    <button id="start">Start</button><script>
      document.getElementById("start").addEventListener("click", async () => {
        const original = [...document.body.childNodes];
        const flags = document.documentElement.dataset;
        const failed = () => {
          flags.state = "failed";
          flags.original = String(original.length === document.body.childNodes.length &&
            original.every((node, index) => node === document.body.childNodes[index]));
        };
        try {
          const { start } = await import(${JSON.stringify(`${generated}mokly.live/${module}`)});
          await start({ data: ${data}, failed });
          flags.state = "ready";
        } catch (error) {
          flags.error = String(error);
          failed();
        }
      });
    </script></body></html>`;
}
