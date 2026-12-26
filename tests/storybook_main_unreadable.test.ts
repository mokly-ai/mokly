import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { build } from "./helpers/static_changes.js";

const main = `export default { stories: [
  { directory: "../specs", titlePrefix: "Library" },
] };`;
const configuration = JSON.stringify({
  roots: [{ dir: "specs" }],
  storybook: { config: ".storybook", url: "https://example.com/" },
});
const stories = `
  export default { title: "Controls/Button", render: () => null };
  export const Primary = {};`;
const skip = process.getuid?.() === 0 && "root can read mode 000 files";
const metaId = "controls-button--primary";
const indexedId = "library-controls-button--primary";

for (const [order, name, candidates, initialId] of [
  ["selected", "main.js", { ".storybook/main.js": main }, metaId],
  [
    "later",
    "main.ts",
    { ".storybook/main.js": main, ".storybook/main.ts": main },
    indexedId,
  ],
] as const) {
  test(
    `An unreadable ${order} main candidate keeps the available story link and stays watched`,
    { skip },
    async (context) => {
      const root = await consumer(context, {
        "mokly.config.json": configuration,
        ...candidates,
        "specs/button.stories.ts": stories,
      });
      const unreadable = path.join(root, ".storybook", name);
      await fs.chmod(unreadable, 0o000);
      const expected = {
        name: "Primary",
        url: `https://example.com/?path=/story/${initialId}`,
      };
      const { index } = await build(
        root,
        ["--strict", "--no-changes"],
        "plain",
        context.signal,
      );
      assert.deepEqual(index.components[0]?.story, expected);
      const running = await serve(context, root, process.env, [], true);
      const url = await running.ready();
      const initial = await completed(url, running.signal, "button");
      assert.deepEqual(initial.index.components[0]?.story, expected);
      await fs.chmod(unreadable, 0o600);
      const updated = await completed(url, running.signal, "button", fetch, {
        afterRevision: initial.index.revision,
      });
      assert.deepEqual(updated.index.components[0]?.story, {
        name: "Primary",
        url: `https://example.com/?path=/story/${indexedId}`,
      });
      await running.close();
    },
  );
}

test(
  "Serve starts when a main folder names an entry in a folder that it cannot list",
  { skip },
  async (context) => {
    const root = await consumer(context, {
      "mokly.config.json": configuration,
      ".storybook/main.js/package.json": '{"main":"lib/entry"}',
      ".storybook/main.js/index.js": main.replace(
        "export default",
        "module.exports =",
      ),
      ".storybook/main.js/lib/note.txt": "The entry is absent.",
      "specs/button.stories.ts": stories,
    });
    const closed = path.join(root, ".storybook/main.js/lib");
    await fs.chmod(closed, 0o311);
    try {
      const running = await serve(context, root, process.env, [], true);
      const url = await running.ready();
      const { index } = await completed(url, running.signal, "button");
      assert.deepEqual(index.components[0]?.story, {
        name: "Primary",
        url: `https://example.com/?path=/story/${indexedId}`,
      });
      await running.close();
    } finally {
      await fs.chmod(closed, 0o755);
    }
  },
);
