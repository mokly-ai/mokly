import assert from "node:assert/strict";
import test from "node:test";

import type { BuildStateV1 } from "../packages/model/src/generated/catalogue/BuildStateV1.js";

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
      fs.rmSync(at("specs/gen"), { recursive: true, force: true });
      fs.mkdirSync(at("specs/gen"));
      fs.writeFileSync(at("specs/gen/made.stories.tsx"), ${JSON.stringify(story)});
      export default { stories: ["../specs"] };`,
    "specs/button.stories.tsx": story,
  });
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  /** Wait until no rebuild runs, waits, or is due for a change that came during the last one. */
  const settled = async () => {
    for (;;) {
      const response = await fetch(`${url}/mokly-viewer/build.json`, {
        signal: running.signal,
      });
      const { rebuild } = (await response.json()) as BuildStateV1;
      assert.ok((rebuild?.number ?? 0) < 20, "the rebuilds never end");
      if (!["waiting", "running"].includes(rebuild?.state ?? "")) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return completed(url, running.signal, "button");
  };
  const entries = ({ index }: Awaited<ReturnType<typeof settled>>) =>
    index.components.map((component) => component.path).sort();
  let current = await settled();
  assert.deepEqual(entries(current), ["button", "gen/made"]);
  for (const file of ["gen/made", "gen/person", "other"]) {
    await write(root, `specs/${file}.stories.tsx`, `${story} // a person`);
    await completed(url, running.signal, "button", fetch, {
      afterRevision: current.index.revision,
    });
    current = await settled();
  }
  assert.deepEqual(entries(current), ["button", "gen/made", "other"]);
  await running.close();
});
