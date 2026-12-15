import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  file,
  frameworkProject,
  main,
} from "./fixtures/storybook_framework.js";
import { build, write } from "./helpers/static_changes.js";

for (const dir of [path.posix.dirname(file), undefined]) {
  const source = dir ? "an explicit directory" : "Storybook discovery";
  test(`Storybook title prefixes preserve framework document keys with ${source}`, async (context) => {
    const { root, folder } = await frameworkProject(context);
    const config = (url?: string) =>
      JSON.stringify({
        roots: [{ dir }],
        storybook: { config: folder, url },
      });
    await write(root, `${folder}/title.json`, '{"prefix":"Public Library"}');
    await write(
      root,
      main,
      `import { readFileSync } from "node:fs";
     export default { framework: "fixture-framework", get stories() {
       const title = readFileSync(new URL("./title.json", import.meta.url), "utf8");
       return [{ directory: "..", titlePrefix: JSON.parse(title).prefix }];
     } };`,
    );
    const options = ["--no-changes", "--strict"];
    await write(root, "mokly.config.json", config());
    const { index: unlinked } = await build(
      root,
      options,
      "plain",
      context.signal,
    );
    await write(root, "mokly.config.json", config("https://example.com/"));
    const { index: linked } = await build(
      root,
      options,
      "plain",
      context.signal,
    );
    assert.deepEqual(unlinked.components[0]?.story, { name: "Primary" });
    assert.deepEqual(linked.components[0]?.story, {
      name: "Primary",
      url: "https://example.com/?path=/story/public-library-story--primary",
    });
    assert.equal(unlinked.components[0]?.views.length, 2);
    assert.deepEqual(
      linked.components[0]?.views,
      unlinked.components[0]?.views,
    );

    await write(root, `${folder}/title.json`, '{"prefix":"New Library"}');
    const { index: updated } = await build(
      root,
      options,
      "plain",
      context.signal,
    );
    assert.deepEqual(updated.components[0]?.story, {
      name: "Primary",
      url: "https://example.com/?path=/story/new-library-story--primary",
    });
    assert.deepEqual(updated.components[0]?.views, linked.components[0]?.views);
  });
}
