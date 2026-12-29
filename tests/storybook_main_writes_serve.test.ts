import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

const stories = await fs.readFile(
  new URL(
    "./fixtures/sidecar/story-links/untitled.stories.tsx",
    import.meta.url,
  ),
  "utf8",
);
const link = (prefix: string) =>
  `https://example.com/?path=/story/${prefix}-button--first-item`;

/**
 * Serve a `main.*` whose story title is the text of `data/title.txt`, and which writes `count` to
 * `data/count.txt` after it read the number there.
 */
async function serveMain(
  context: TestContext,
  count: string,
  roots: object[],
  title = "First",
) {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots,
      storybook: { config: ".storybook", url: "https://example.com/" },
    }),
    ".storybook/main.mjs": `import fs from "node:fs";
      const at = (name) => new URL("../" + name, import.meta.url);
      fs.appendFileSync(at("loads.log"), "x");
      const number = Number(fs.readFileSync(at("data/count.txt"), "utf8"));
      const title = fs.readFileSync(at("data/title.txt"), "utf8");
      fs.writeFileSync(at("data/count.txt"), String(${count}));
      if (title === "") throw new Error("no title");
      const titlePrefix = title === "count" ? "N" + number : title;
      export default { stories: [{ directory: "../specs", titlePrefix }] };`,
    "data/count.txt": "0",
    "data/title.txt": title,
    "specs/button.stories.tsx": stories,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const loads = async () =>
    (await fs.readFile(path.join(root, "loads.log"), "utf8")).length;
  return {
    running,
    write: (file: string, text: string) => write(root, file, text),
    /** Wait for the story link of `prefix`, or for a story without a link. */
    async shows(prefix?: string) {
      const expected = prefix && link(prefix);
      let current = await completed(url, running.signal, "button");
      while (current.index.components[0]?.story?.url !== expected)
        current = await completed(url, running.signal, "button", fetch, {
          afterRevision: current.index.revision,
        });
    },
    /** Wait until no load came for a second. Give the loads until then, which stay below `most`. */
    async settled(most: number) {
      for (let count = await loads(); ;) {
        assert.ok(count <= most, `${count} loads, at most ${most}`);
        await new Promise((resolve) => setTimeout(resolve, 1_000));
        const now = await loads();
        if (now === count) return count;
        count = now;
      }
    },
  };
}

test("Serve ends the rebuilds of a main that writes the same text to its own input", async (context) => {
  const lab = await serveMain(context, "7", [{ dir: "specs" }]);
  await lab.shows("first");
  let loads = await lab.settled(3);
  for (const [file, text, prefix] of [
    ["data/title.txt", "Second", "second"],
    ["data/title.txt", "count", "n7"],
    ["data/count.txt", "5", "n7"],
    ["data/title.txt", "Third", "third"],
  ] as const) {
    await lab.write(file, text);
    await lab.shows(prefix);
    loads = await lab.settled(loads + 4);
  }
  await lab.running.close();
});

test("Serve takes each text that settles from a main that writes its own input", async (context) => {
  const lab = await serveMain(
    context,
    "Math.min(number + 1, 3)",
    [{}],
    "count",
  );
  await lab.shows("n3");
  const loads = await lab.settled(6);
  await lab.write("data/count.txt", "0");
  await lab.settled(loads + 8);
  await lab.shows("n3");
  await lab.running.close();
});

test("Serve ends the rebuilds of a main that fails after a new text for its own input", async (context) => {
  const lab = await serveMain(context, "number + (title === '')", [{}]);
  await lab.shows("first");
  let loads = await lab.settled(3);
  await lab.write("data/title.txt", "");
  await lab.running.wait("stderr", /main\.mjs: Storybook/);
  loads = await lab.settled(loads + 12);
  await lab.write("data/title.txt", "Second");
  await lab.shows("second");
  await lab.settled(loads + 4);
  await lab.running.close();
});
