import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { viteFixture } from "./fixtures/vite/support.js";
import {
  viteChangesFixture,
  viteComparisonDocument,
} from "./fixtures/vite_changes.js";
import { reportDuration } from "./helpers/durations.js";
import { link, write } from "./helpers/native_resolution.js";
import { build, git } from "./helpers/static_changes.js";

test("Vite Changes compiles the extracted base with its own setup and the selected installation", async (context) => {
  await reportDuration(
    "Vite base Changes",
    (line) => context.diagnostic(line),
    async () => {
      const fixture = await viteChangesFixture(context);
      const result = await build(fixture.root);
      assert.ok(result.index.comparisonUrl, result.stderr);
      assert.equal(result.index.baseCommit, fixture.base);
      assert.deepEqual(
        result.index.screens.map(({ path, changes }) => ({ path, ...changes })),
        [{ path: "vite", status: "ready", included: true, kind: "changed" }],
      );
      const before = await fs.readFile(
        viteComparisonDocument(
          result.output,
          result.index.comparisonUrl,
          "before",
        ),
        "utf8",
      );
      const after = await fs.readFile(
        viteComparisonDocument(
          result.output,
          result.index.comparisonUrl,
          "after",
        ),
        "utf8",
      );
      assert.match(
        before,
        /base setup\|base env\|base source\|dependency\|configured\|modules=false/,
      );
      assert.match(
        after,
        /head setup\|head env\|head source\|dependency\|configured\|modules=true/,
      );
      assert.doesNotMatch(result.stderr, /base-dependencies/);
    },
  );
});

test("Vite Changes shows a repository file that only an installed package loads", async (context) => {
  const fixture = await viteFixture(context);
  await fs.rm(path.join(fixture.root, "src"), { recursive: true });
  await fs.rm(path.join(fixture.root, "vite.config.ts"));
  const modules = path.join(fixture.root, "src/node_modules");
  await link(path.join(fixture.root, "local"), path.join(modules, "local"));
  await write(
    path.join(modules, "installed/index.js"),
    'exports.text = require("local");',
  );
  const file = (name: string, text: string) =>
    write(path.join(fixture.root, name), text);
  await file(".gitignore", "node_modules/\n.context/\n");
  await file(
    "mokly.config.json",
    '{ "compiler": "vite", "roots": [{ "dir": "src" }], "review": { "base": "fixture-base" } }',
  );
  for (const [name, imports] of [
    ["reached", 'import { text } from "installed";'],
    ["other", 'const text = "other";'],
  ])
    await file(
      `src/${name}.mockup.ts`,
      `import { definePage } from "@mokly/mokly"; ${imports}
       export const page = definePage({ path: "${name}", title: "${name}", description: "",
         render: () => "<!doctype html><html><head></head><body>" + text + "</body></html>" });`,
    );
  await file("local/package.json", '{ "name": "local" }');
  await file("local/index.js", 'module.exports = "before";');
  await git(fixture.root, "init", "-q");
  await commit(fixture.root, "base");
  await git(fixture.root, "branch", "fixture-base");
  await file("local/index.js", 'module.exports = "after";');
  await commit(fixture.root, "change a repository package");

  const { index, stderr } = await build(fixture.root);

  assert.deepEqual(
    index.pages.map(({ path, changes }) => ({ path, ...changes })),
    [
      { path: "other", status: "ready", included: false, kind: "unmodified" },
      { path: "reached", status: "ready", included: true, kind: "changed" },
    ],
    stderr,
  );
});

async function commit(root: string, message: string) {
  await git(root, "add", ".");
  await git(
    root,
    "-c",
    "user.name=Mokly Test",
    "-c",
    "user.email=test@example.com",
    "commit",
    "-qm",
    message,
  );
}
