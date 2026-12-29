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
  await write(
    path.join(modules, "located/index.js"),
    'require.resolve("local/style.css"); exports.text = "located";',
  );
  const file = (name: string, text: string) =>
    write(path.join(fixture.root, name), text);
  await file(".gitignore", "node_modules/\n.context/\n");
  await file(
    "mokly.config.json",
    '{ "compiler": "vite", "roots": [{ "dir": "src" }], "review": { "base": "fixture-base" } }',
  );
  await file(
    "src/reached.mockup.ts",
    `import { definePage } from "@mokly/mokly"; import { text } from "installed";
     export const page = definePage({ path: "reached", title: "reached", description: "",
       render: () => "<!doctype html><html><head></head><body>" + text + "</body></html>" });`,
  );
  await file(
    "src/located.mockup.ts",
    `import { defineScreen } from "@mokly/mokly"; import { text } from "located";
     export const screen = defineScreen({ path: "located", title: "located", description: "", render: () => text });`,
  );
  await file("local/package.json", '{ "name": "local" }');
  await file("local/index.js", 'module.exports = "before";');
  await file("local/style.css", "body { color: red; }");
  await git(fixture.root, "init", "-q");
  await commit(fixture.root, "base");
  await git(fixture.root, "branch", "fixture-base");
  await file("local/index.js", 'module.exports = "after";');
  await commit(fixture.root, "change a repository package");

  const { index, stderr } = await build(fixture.root);

  assert.deepEqual(
    [...index.pages, ...index.screens].map(({ path, changes }) => ({
      path,
      ...changes,
    })),
    [
      { path: "reached", status: "ready", included: true, kind: "changed" },
      { path: "located", status: "ready", included: false, kind: "unmodified" },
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
