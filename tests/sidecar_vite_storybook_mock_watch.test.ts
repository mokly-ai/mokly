import assert from "node:assert/strict";
import test from "node:test";

import {
  dependencyFiles,
  manualModule,
  mockPreview,
  mockSession,
  preview,
  realModule,
  realSession,
} from "./fixtures/storybook_mocks.js";
import { story, storyProject, storySource } from "./fixtures/storybook_vite.js";
import { completed, serve } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

for (const [kind, specifier, candidate, source] of [
  [
    "a local module",
    "../session.ts",
    manualModule,
    { [realModule]: realSession },
  ],
  [
    "an installed package",
    "folder-installed",
    "packages/ui/__mocks__/folder-installed.js",
    dependencyFiles(
      "folder-installed",
      { type: "module", main: "index.js" },
      { "index.js": realSession },
    ),
  ],
] as const)
  test(`Serve uses a manual Storybook mock of ${kind} added to an existing directory`, async (context) => {
    const root = await storyProject(context, {
      ...source,
      [preview]: mockPreview(`sb.mock(import(${JSON.stringify(specifier)}));`),
      "packages/ui/__mocks__/other.ts": "export {};",
      [story]: storySource(
        "String(session())",
        `import { session } from ${JSON.stringify(specifier)};`,
      ),
    });
    const running = await serve(context, root, process.env, [], true);
    const url = await running.ready();
    const read = async () =>
      (
        await fetch(`${url}/static/mokly-generated/card/index.mobile.html`, {
          signal: running.signal,
        })
      ).text();
    let current = await completed(url, running.signal, "card");
    assert.match(await read(), /<output>undefined<\/output>/);
    await write(root, candidate, mockSession);
    // Serve can rebuild once after its start, before the edit.
    while (!/<output>mock session<\/output>/.test(await read()))
      current = await completed(url, running.signal, "card", fetch, {
        afterRevision: current.index.revision,
      });
    await running.close();
  });
