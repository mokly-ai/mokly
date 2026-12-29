import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

const story = `export default { render: () => <p>Story</p> };
  export const First = {};`;

test("Serve ends the rebuilds of a main that makes a folder of a source root again", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [{ dir: "specs" }],
      storybook: { config: ".storybook", url: "https://example.com/" },
    }),
    ".storybook/main.mjs": `import fs from "node:fs";
      const at = (name) => new URL("../" + name, import.meta.url);
      fs.appendFileSync(at("loads.log"), "x");
      fs.rmSync(at("specs/gen"), { recursive: true, force: true });
      fs.mkdirSync(at("specs/gen"));
      fs.writeFileSync(at("specs/gen/made.stories.tsx"), ${JSON.stringify(story)});
      export default { stories: ["../specs"] };`,
    "specs/button.stories.tsx": story,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const loads = async () =>
    (await fs.readFile(path.join(root, "loads.log"), "utf8")).length;
  /** Wait until no load came for two seconds. Rebuilds without an end pass 40 loads. */
  const settled = async () => {
    for (let count = await loads(); ;) {
      assert.ok(count < 40, `${count} loads`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      const now = await loads();
      if (now === count) return count;
      count = now;
    }
  };
  const entries = async () => {
    const { index } = await completed(url, running.signal, "button");
    return index.components.map((component) => component.path).sort();
  };
  await settled();
  assert.deepEqual(await entries(), ["button", "gen/made"]);
  for (const file of ["gen/made", "gen/person", "other"]) {
    const before = await loads();
    await write(root, `specs/${file}.stories.tsx`, `${story} // a person`);
    while ((await loads()) === before)
      await new Promise((resolve) => setTimeout(resolve, 50));
    await settled();
  }
  assert.deepEqual(await entries(), ["button", "gen/made", "other"]);
  await running.close();
});
