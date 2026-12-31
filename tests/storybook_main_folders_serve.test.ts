import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BuildStateV1 } from "../packages/model/src/generated/catalogue/BuildStateV1.js";

import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { write } from "./helpers/static_changes.js";

const story = `export default { render: () => <p>Story</p> };
  export const First = {};`;

/**
 * Serve a source root `specs` with a `main.*` that runs `change` in each load. `links` gives links
 * to folders.
 */
async function serving(
  context: TestContext,
  change: string,
  files: Record<string, string> = {},
  links: Record<string, string> = {},
) {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [{ dir: "specs" }],
      storybook: { config: ".storybook", url: "https://example.com/" },
    }),
    ".storybook/main.mjs": `import fs from "node:fs";
      import { execFileSync } from "node:child_process";
      import path from "node:path";
      const at = (name) => path.join(import.meta.dirname, "..", name);
      ${change}
      export default { stories: ["../specs"] };`,
    "specs/button.stories.tsx": story,
    ...files,
  });
  for (const [link, target] of Object.entries(links))
    await fs.symlink(
      path.join(root, target),
      path.join(root, link),
      "junction",
    );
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
  let current = await settled();
  const entries = () =>
    current.index.components.map((component) => component.path).sort();
  /** Make the edit of a person, and wait until the rebuilds after it end. */
  const edit = async (change: () => Promise<unknown>) => {
    await change();
    await completed(url, running.signal, "button", fetch, {
      afterRevision: current.index.revision,
    });
    current = await settled();
  };
  const save = (file: string, text = `${story} // a person`) =>
    edit(() => write(root, file, text));
  return { root, entries, edit, save, close: () => running.close() };
}

test("Serve ends the rebuilds of a main that makes a folder of a source root again", async (context) => {
  const lab = await serving(
    context,
    `fs.rmSync(at("specs/gen"), { recursive: true, force: true });
      fs.mkdirSync(at("specs/gen"));
      fs.writeFileSync(at("specs/gen/made.stories.tsx"), ${JSON.stringify(story)});`,
  );
  assert.deepEqual(lab.entries(), ["button", "gen/made"]);
  for (const file of ["gen/made", "gen/person", "other"])
    await lab.save(`specs/${file}.stories.tsx`);
  assert.deepEqual(lab.entries(), ["button", "gen/made", "other"]);
  await lab.close();
});

test("Serve ends the rebuilds of a main whose process makes a folder and a link again", async (context) => {
  const child = `const fs = require("node:fs");
    fs.mkdirSync("specs/tmp");
    fs.rmdirSync("specs/tmp");
    fs.rmSync("specs/gen", { recursive: true, force: true });
    fs.mkdirSync("specs/gen");
    fs.copyFileSync("made.txt", "specs/gen/made.stories.tsx");
    fs.rmSync("specs/link", { recursive: true, force: true });
    fs.symlinkSync(require("node:path").resolve("real"), "specs/link", "junction");`;
  const lab = await serving(
    context,
    `execFileSync(process.execPath, ["-e", ${JSON.stringify(child)}], { cwd: at(".") });
      fs.rmSync(at("specs/own"), { recursive: true, force: true });
      fs.symlinkSync(at("real"), at("specs/own"), "junction");`,
    { "made.txt": story, "real/linked.stories.tsx": story },
  );
  assert.deepEqual(lab.entries(), ["button", "gen/made"]);
  for (const file of ["gen/made", "gen/person", "other"])
    await lab.save(`specs/${file}.stories.tsx`);
  assert.deepEqual(lab.entries(), ["button", "gen/made", "other"]);
  await lab.edit(() => fs.rm(path.join(lab.root, "specs/other.stories.tsx")));
  assert.deepEqual(lab.entries(), ["button", "gen/made"]);
  await lab.close();
});

test("Serve ends the rebuilds of a main whose process writes files in their place", async (context) => {
  const child = `const fs = require("node:fs");
    fs.mkdirSync("specs/gen", { recursive: true });
    for (const file of ["specs/gen/made", "alias/linked"])
      fs.copyFileSync("made.txt", file + ".stories.tsx");
    fs.copyFileSync("label.txt", "parts/label.ts");
    fs.rmSync("ruled/gen", { recursive: true, force: true });
    fs.mkdirSync("ruled/gen", { recursive: true });
    fs.copyFileSync("label.txt", "ruled/gen/made.txt");`;
  const lab = await serving(
    context,
    `execFileSync(process.execPath, ["-e", ${JSON.stringify(child)}], { cwd: at(".") });`,
    {
      "mokly.config.json": JSON.stringify({
        roots: [{ dir: "specs" }, { dir: "alias" }],
        storybook: { config: ".storybook", url: "https://example.com/" },
        watch: { rules: [{ action: "rebuild", paths: ["ruled/**"] }] },
      }),
      "made.txt": story,
      "label.txt": `export const label = "First";`,
      "parts/label.ts": "",
      "real/linked.stories.tsx": story,
      "specs/button.stories.tsx": `import { label } from "../parts/label";
        export default { render: () => <p>{label}</p> };
        export const First = {};`,
    },
    { alias: "real" },
  );
  assert.deepEqual(lab.entries(), ["button", "gen/made", "linked"]);
  for (const file of [
    "specs/gen/made.stories.tsx",
    "alias/linked.stories.tsx",
    "real/linked.stories.tsx",
    "parts/label.ts",
    "ruled/gen/made.txt",
    "ruled/gen/person.txt",
  ])
    await lab.save(file);
  await lab.save("real/person.stories.tsx");
  await lab.save("specs/other.stories.tsx");
  assert.deepEqual(lab.entries(), [
    "button",
    "gen/made",
    "linked",
    "other",
    "person",
  ]);
  await lab.close();
});
