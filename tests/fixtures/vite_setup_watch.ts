import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import { readCatalogueIndex } from "../../packages/viewer/src/catalogue/index_reader.js";
import { consumer, serve } from "../helpers/mokly_serve.js";
import { write } from "../helpers/static_changes.js";

import { component, htmlScreen, stylesheetConfig } from "./vite_stylesheets.js";

const rebuildRule = { rules: [{ action: "rebuild", paths: ["data/*.txt"] }] };

export function rebuildFixture(context: TestContext, vite: boolean) {
  return consumer(context, {
    "mokly.config.json": stylesheetConfig([], {
      compiler: vite ? "vite" : "mokly",
      watch: rebuildRule,
    }),
    "vite.config.ts": `import { readFileSync, readdirSync } from 'node:fs';
const directory = new URL('./data/', import.meta.url);
const text = readdirSync(directory).filter(name => name.endsWith('.txt')).sort()
  .map(name => readFileSync(new URL(name, directory), 'utf8')).join('|');
export default { define: { __COPY__: JSON.stringify(text) } };`,
    "src/card.mockup.tsx": component(
      "",
      vite ? "<p>{__COPY__}</p>" : "<p>esbuild</p>",
    ),
    "data/copy.txt": "before",
  });
}

export function broadRebuildFixture(context: TestContext) {
  const screen = (
    name: string,
    imports: string,
    contents: string,
  ) => `${imports}
import { defineScreen } from '@mokly/mokly';
export default defineScreen({ path: '${name}', title: '${name}', description: '',
  render: () => <p>{${contents}}|{__COPY__}</p>,
});`;
  return consumer(context, {
    "mokly.config.json": stylesheetConfig(["src/site.css"], {
      watch: { rules: [{ action: "rebuild", paths: ["src/**"] }] },
    }),
    "vite.config.ts": `import { appendFileSync, readFileSync } from 'node:fs';
appendFileSync(new URL('./setups.log', import.meta.url), 'setup\\n');
const { copy } = JSON.parse(readFileSync(new URL('./src/copy.json', import.meta.url), 'utf8'));
export default { define: { __COPY__: JSON.stringify(copy) } };`,
    "setups.log": "",
    "src/copy.json": '{"copy":"before"}',
    "src/helper.ts": 'export const label = "helper-before";',
    "src/site.css": ".card { color: teal }",
    "src/card.mockup.tsx": screen(
      "card",
      'import { label } from "./helper";',
      "label",
    ),
    "src/other.mockup.tsx": screen("other", "", '"other"'),
  });
}

export function setups(root: string) {
  return fs.readFile(path.join(root, "setups.log"), "utf8");
}

export function postcssFixture(
  context: TestContext,
  rebuildFiles: string[] = [],
) {
  return consumer(context, {
    "mokly.config.json": stylesheetConfig(
      ["styles/site.css"],
      rebuildFiles.length
        ? { watch: { rules: [{ action: "rebuild", paths: rebuildFiles }] } }
        : undefined,
    ),
    "vite.config.ts": `import { join } from 'node:path';
export default { root: 'app', css: { postcss: join(import.meta.dirname, 'tools/css') } };`,
    "package.json": '{"private":true,"workspaces":["app"]}',
    "app/package.json": '{"private":true}',
    "tools/css/.gitkeep": "",
    "src/home.screen.html": htmlScreen,
    "styles/site.css": ".site { color: teal }",
  });
}

export function postcssConfig(color: string) {
  return `module.exports = ${postcssPlugins(JSON.stringify(color))};`;
}

export function postcssPlugins(colorExpression: string) {
  return `{ plugins: [{ postcssPlugin: 'color', Once(root) {
    root.walkDecls('color', decl => { decl.value = ${colorExpression}; });
  } }] }`;
}

/**
 * Give each file of the project an old time, as an install does. Serve takes a file that changed up
 * to 100 ms before its start as an edit, and then builds again without an edit of the test.
 */
async function age(root: string) {
  const saved = new Date("1985-10-26T08:15:00Z");
  const entries = await fs.readdir(root, {
    recursive: true,
    withFileTypes: true,
  });
  for (const entry of entries)
    if (entry.isFile())
      await fs.utimes(path.join(entry.parentPath, entry.name), saved, saved);
}

export async function withSetupWatch(
  context: TestContext,
  root: string,
  check: (watch: {
    publish: (edit: () => Promise<void>) => Promise<void>;
    read: (route: string) => Promise<string>;
    /** Wait until a published version of the route matches. */
    reach: (route: string, expected: RegExp) => Promise<void>;
    /** Wait until Serve compared a page, and give its change, or the state of an index without one. */
    change: (page: string) => Promise<string>;
    write: (file: string, text: string) => Promise<void>;
    remove: (file: string) => Promise<void>;
  }) => Promise<void>,
  sidecars = 1,
) {
  await age(root);
  const server = await serve(context, root, process.env, [], true, sidecars);
  const url = await server.ready();
  const signal = AbortSignal.any([context.signal, server.signal]);
  const events = await fetch(`${url}/mokly-viewer/events`, { signal });
  assert.equal(events.status, 200);
  assert.ok(events.body);
  const updates = events.body.getReader();
  const generation = async () => {
    const response = await fetch(`${url}/mokly-viewer/index.json`, { signal });
    assert.equal(response.status, 200);
    return readCatalogueIndex(await response.json()).live?.generation;
  };
  const read = async (route: string) => {
    const response = await fetch(`${url}/static/mokly-generated/${route}`, {
      signal,
    });
    const text = await response.text();
    assert.equal(response.status, 200, text);
    return text;
  };
  try {
    await check({
      publish: async (edit) => {
        const previous = await generation();
        assert.ok(previous);
        await edit();
        while ((await generation()) === previous) {
          assert.equal(
            (await updates.read()).done,
            false,
            server.output.stderr,
          );
        }
      },
      read,
      reach: async (route, expected) => {
        while (!expected.test(await read(route)))
          assert.equal(
            (await updates.read()).done,
            false,
            server.output.stderr,
          );
      },
      change: async (page) => {
        for (;;) {
          const response = await fetch(`${url}/mokly-viewer/index.json`, {
            signal,
          });
          const { changesStatus, pages } = (await response.json()) as {
            changesStatus: string;
            pages: { path: string; changes?: { kind: string } }[];
          };
          const found = pages.find(({ path }) => path === page)?.changes?.kind;
          if (changesStatus === "ready" && found) return found;
          if (changesStatus === "unavailable") return changesStatus;
          assert.equal(
            (await updates.read()).done,
            false,
            server.output.stderr,
          );
        }
      },
      write: (file, text) => write(root, file, text),
      remove: (file) => fs.rm(path.join(root, file)),
    });
  } finally {
    if (!signal.aborted) await updates.cancel();
    await server.close();
  }
}
