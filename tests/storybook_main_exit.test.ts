import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { build, write } from "./helpers/static_changes.js";

const stories = await fs.readFile(
  new URL(
    "./fixtures/sidecar/story-links/untitled.stories.tsx",
    import.meta.url,
  ),
  "utf8",
);
const config = (root: object) =>
  JSON.stringify({
    roots: [root],
    storybook: { config: ".storybook", url: "https://example.com/" },
  });
/** A `main.*` that ends its worker while the data file has no text. */
const main = (change = "") => `import fs from "node:fs";
  const data = new URL("../.context/prefix.txt", import.meta.url);
  const prefix = fs.readFileSync(data, "utf8").trim();
  ${change}
  if (!prefix) process.exit(1);
  export default { stories: [{ directory: "../specs", titlePrefix: prefix }] };`;
const link = (prefix: string) => ({
  name: "First Item",
  url: `https://example.com/?path=/story/${prefix}-button--first-item`,
});

test("Serve restores a Storybook link when data read by a main that exits is repaired", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": config({ dir: "specs" }),
    ".storybook/main.mjs": main(),
    ".context/prefix.txt": "First",
    "specs/button.stories.tsx": stories,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  let current = await completed(url, running.signal, "button");
  assert.deepEqual(current.index.components[0]?.story, link("first"));
  for (const [text, story] of [
    ["", { name: "First Item", url: undefined }],
    ["Second", link("second")],
  ] as const) {
    await write(root, ".context/prefix.txt", text);
    while (current.index.components[0]?.story?.url !== story.url)
      current = await completed(url, running.signal, "button", fetch, {
        afterRevision: current.index.revision,
      });
  }
  await running.close();
});

test("Serve repairs required stories through a file that only the failed main read", async (context) => {
  for (const failure of ["process.exit(1);", 'throw new Error("no prefix");']) {
    const root = await consumer(context, {
      "mokly.config.json": config({}),
      ".storybook/main.mjs":
        'export default { stories: [{ directory: "../specs", titlePrefix: "First" }] };',
      ".context/prefix.txt": "",
      "specs/button.stories.tsx": stories,
    });
    const running = await serve(context, root, process.env, [], true);
    const url = await running.ready();
    let current = await completed(url, running.signal, "button");
    assert.deepEqual(current.index.components[0]?.story, link("first"));
    await write(
      root,
      ".storybook/main.mjs",
      main().replace("process.exit(1);", failure),
    );
    await running.wait("stderr", /main\.mjs: Storybook/);
    await write(root, ".context/prefix.txt", "Second");
    while (current.index.components[0]?.story?.url !== link("second").url)
      current = await completed(url, running.signal, "button", fetch, {
        afterRevision: current.index.revision,
      });
    await running.close();
  }
});

test("A build checks each file that an exiting main read, but no file that it wrote", async (context) => {
  const files = {
    "mokly.config.json": config({ dir: "specs" }),
    ".context/prefix.txt": "",
    "specs/button.stories.tsx": stories,
  };
  const options = ["--no-changes"];
  const own = await consumer(context, {
    ...files,
    ".storybook/main.mjs": main('fs.writeFileSync(data, "\\n");'),
  });
  const { index } = await build(own, options, "plain", context.signal);
  assert.deepEqual(index.components[0]?.story, { name: "First Item" });

  const other = await consumer(context, {
    ...files,
    ".storybook/main.mjs": main(
      `fs.writeFileSync(new URL("../read", import.meta.url), "");
      while (!fs.existsSync(new URL("../changed", import.meta.url)))
        await new Promise((resolve) => setTimeout(resolve, 10));`,
    ),
  });
  const changing = (async () => {
    while (!(await fs.readdir(other)).includes("read"))
      await new Promise((resolve) => setTimeout(resolve, 10));
    await write(other, ".context/prefix.txt", " ");
    await write(other, "changed", "");
  })();
  await assert.rejects(
    build(other, options, "plain", context.signal),
    /Inputs changed during the build: .*prefix\.txt/,
  );
  await changing;
});
