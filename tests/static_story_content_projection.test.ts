import assert from "node:assert/strict";
import test from "node:test";

import type { EntryDetailV4 } from "../packages/model/dist/index.js";

import {
  contentCases,
  contentComponents,
  contentConsumer,
  contentStories,
} from "./fixtures/sidecar/story-content-comparison.js";
import { viteFixture } from "./fixtures/vite/support.js";
import { build, git, json, write } from "./helpers/static_changes.js";

const changed = { status: "ready", included: true, kind: "changed" };
const unmodified = { status: "ready", included: false, kind: "unmodified" };

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} Changes retains edits to supplied story content`, async (context) => {
    const { root } = await viteFixture(context);
    await write(root, ".gitignore", "node_modules/\n.context/\n");
    await write(
      root,
      "mokly.config.json",
      JSON.stringify({
        compiler: vite ? "vite" : "mokly",
        roots: [{ dir: "usage" }],
        review: { base: "fixture-base" },
      }),
    );
    await write(root, "usage/components.tsx", contentComponents("Before"));
    for (const [file, source] of Object.entries(contentStories))
      await write(root, `usage/${file}`, source);
    const consumer = (name: string, element: string) =>
      write(
        root,
        `usage/use-${name}.mockup.tsx`,
        contentConsumer(name, element),
      );
    for (const [name, [before]] of Object.entries(contentCases))
      await consumer(name, before);
    await consumer("placed", "<Placed><i>Same child</i></Placed>");
    await consumer("unplaced", "<Unplaced><i>Same child</i></Unplaced>");
    await consumer("nested", "<Nested><i>Unused child</i></Nested>");
    for (const args of [
      ["init", "-q"],
      ["config", "user.name", "Mokly Test"],
      ["config", "user.email", "test@example.com"],
      ["add", "."],
      ["commit", "-qm", "base catalogue"],
      ["branch", "fixture-base"],
    ])
      await git(root, ...args);

    await write(root, "usage/components.tsx", contentComponents("After"));
    for (const [name, [, after]] of Object.entries(contentCases))
      await consumer(name, after);
    const result = await build(root, [], "plain");
    const screens = new Map(
      result.index.screens.map(({ path, changes }) => [path, changes]),
    );
    for (const name of Object.keys(contentCases))
      await context.test(name, () => {
        assert.deepEqual(screens.get(`use-${name}`), changed);
      });

    for (const [name, expected, placed] of [
      ["placed", unmodified, true],
      ["unplaced", changed, false],
    ] as const)
      await context.test(
        `${name} slot with unchanged input and an implementation edit`,
        async () => {
          const detail = await json<EntryDetailV4>(
            result.output,
            `mokly-viewer/entries/use-${name}.json`,
          );
          const usage = detail.views[0]?.usage;
          assert.equal(usage?.status, "ready");
          assert.equal(usage.slots.length, 1);
          assert.equal(
            usage.ranges.some(({ target }) => target.kind === "slot"),
            placed,
          );
          assert.deepEqual(
            result.index.components.find(
              ({ path }) => path.toLowerCase() === name,
            )?.changes,
            changed,
          );
          assert.deepEqual(screens.get(`use-${name}`), expected);
        },
      );
    await context.test(
      "nested instances still fold inside a transparent use",
      () => {
        assert.deepEqual(screens.get("use-nested"), unmodified);
      },
    );
  });
}
