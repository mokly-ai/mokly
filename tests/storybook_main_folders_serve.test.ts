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
  let current = await completed(url, running.signal, "button");
  /** Wait until no rebuild runs and none came for two seconds. */
  const settled = async () => {
    for (let count = -1; count !== (await loads());) {
      count = await loads();
      assert.ok(count < 40, `${count} loads`);
      await new Promise((resolve) => setTimeout(resolve, 2_000));
      current = await completed(url, running.signal, "button");
    }
  };
  const entries = () =>
    current.index.components.map((component) => component.path).sort();
  await settled();
  assert.deepEqual(entries(), ["button", "gen/made"]);
  for (const file of ["gen/made", "gen/person", "other"]) {
    await write(root, `specs/${file}.stories.tsx`, `${story} // a person`);
    current = await completed(url, running.signal, "button", fetch, {
      afterRevision: current.index.revision,
    });
    await settled();
  }
  assert.deepEqual(entries(), ["button", "gen/made", "other"]);
  await running.close();
});
