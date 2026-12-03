import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

const untitled = () =>
  fs.readFile(
    new URL(
      "./fixtures/sidecar/story-links/untitled.stories.tsx",
      import.meta.url,
    ),
    "utf8",
  );

/**
 * The first completed revision after `after` whose button story has a link.
 * A rebuild that began before a test's write, or that read the written file
 * while it was still empty, can publish one more completed revision without
 * the link.
 */
async function linkedRevision(url: string, signal: AbortSignal, after: number) {
  let current = await completed(url, signal, "button", fetch, {
    afterRevision: after,
  });
  while (current.index.components[0]?.story?.url === undefined) {
    current = await completed(url, signal, "button", fetch, {
      afterRevision: current.index.revision,
    });
  }
  return current;
}

test("Serve adds story links when a watched main file appears", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [
        {
          dir: "specs",
          storybook: { config: ".storybook", url: "https://example.com/" },
        },
      ],
    }),
    ".storybook/preview.ts": "export default {};",
    "specs/button.stories.tsx": await untitled(),
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const initial = await completed(url, running.signal, "button");
  assert.deepEqual(initial.index.components[0]?.story, { name: "First Item" });
  await write(
    root,
    ".storybook/main.ts",
    'export default { stories: [{ directory: "../specs", titlePrefix: "Library" }] };',
  );
  const updated = await linkedRevision(
    url,
    running.signal,
    initial.index.revision,
  );
  assert.deepEqual(updated.index.components[0]?.story, {
    name: "First Item",
    url: "https://example.com/?path=/story/library-button--first-item",
  });
  assert.deepEqual(
    updated.index.components[0]?.views,
    initial.index.components[0]?.views,
  );
  assert.deepEqual(
    updated.detail.views.map(({ documentKey }) => documentKey),
    initial.detail.views.map(({ documentKey }) => documentKey),
  );
  await running.close();
});

test("Serve restores a Storybook link when data read by a failed main is repaired", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [
        {
          dir: "specs",
          storybook: { config: ".storybook", url: "https://example.com/" },
        },
      ],
    }),
    ".storybook/main.mjs": `import { promises as fs } from "node:fs";
      const prefix = await fs.readFile(new URL("../.context/prefix.txt", import.meta.url), "utf8");
      if (!prefix.trim()) throw new Error("missing title prefix");
      export default { stories: [{ directory: "../specs", titlePrefix: prefix }] };`,
    ".context/prefix.txt": "",
    "specs/button.stories.tsx": await untitled(),
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const initial = await completed(url, running.signal, "button");
  assert.deepEqual(initial.index.components[0]?.story, { name: "First Item" });
  await write(root, ".context/prefix.txt", "Library");
  const updated = await linkedRevision(
    url,
    running.signal,
    initial.index.revision,
  );
  assert.deepEqual(updated.index.components[0]?.story, {
    name: "First Item",
    url: "https://example.com/?path=/story/library-button--first-item",
  });
  await running.close();
});
