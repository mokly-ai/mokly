import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";
import { git, write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";

const source = "packages/local/lib.js";
const rules = ".gitignore";
const page = (expression: string, imports = "") => `${imports}
  import { definePage } from "@mokly/mokly";
  export const page = definePage({ title: "Page", description: "",
    render: () => "<!doctype html><html><head></head><body>" + ${expression} + "</body></html>",
  });`;

/**
 * A project whose installed package `reader` loads the ignored build of a workspace package. The
 * base commit has the files of `base` in place of the working ones.
 */
async function project(
  context: TestContext,
  base: Record<string, string> = {},
) {
  const files = {
    "vite.config.mjs": "export default {};",
    "src/build.mockup.ts": page("label", 'import { label } from "reader";'),
  };
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [{ dir: "src" }],
      compiler: "vite",
      review: { base: "fixture-base" },
    }),
    [rules]: "node_modules\ndist\nmokly-static\n",
    [source]: "first",
    "packages/local/package.json":
      '{ "name": "lab-local", "main": "dist/index.js" }',
    "src/other.mockup.ts": page("0"),
    ...files,
    ...base,
  });
  // The root installation is a link to the one of this repository.
  const modules = path.join(root, "src/node_modules");
  await link(path.join(root, "packages/local"), `${modules}/lab-local`);
  await git(root, "init", "-q", "-b", "main");
  await git(root, "config", "user.name", "Fixture");
  await git(root, "config", "user.email", "fixture@example.test");
  await git(root, "add", "-A");
  await git(root, "commit", "-qm", "base");
  await git(root, "branch", "fixture-base");
  for (const [file, text] of Object.entries({
    ...files,
    "packages/local/dist/index.js": 'exports.label = "build";',
    "src/node_modules/reader/package.json": "{}",
    "src/node_modules/reader/index.js":
      'exports.label = require("lab-local").label; exports.edit = require("editor").edit;',
    "src/node_modules/editor/package.json": "{}",
    "src/node_modules/editor/index.js": `exports.edit = () => {
      require("node:fs").writeFileSync(__dirname + "/../../../${source}", "second");
      return "";
    };`,
  }))
    await write(root, file, text);
  return root;
}

for (const [time, base] of [
  [
    "page",
    {
      "src/build.mockup.ts": page(
        "edit() + label",
        'import { edit, label } from "reader";',
      ),
    },
  ],
  [
    "setup",
    {
      "vite.config.mjs": `import { createRequire } from "node:module";
        const { label } = createRequire(import.meta.dirname + "/src/page.js")("reader");
        export default { define: { LABEL: JSON.stringify(label) } };`,
      "src/build.mockup.ts": page(
        "edit() + LABEL",
        'import { edit } from "editor";',
      ),
    },
  ],
] as const)
  test(`a build stops when a package changes after the ${time} of a Vite base loaded its ignored build`, async (context) => {
    const root = await project(context, base);
    const { code, stderr } = await command(root, "build", []).result;
    assert.equal(code, 1, stderr);
    assert.match(stderr, /Inputs changed during the build/u);
    assert.match(stderr, /packages\/local\/lib\.js/u);
  });

for (const [name, base, head, status] of [
  [
    "another file",
    'module.exports = () => { throw new Error("base fails"); };',
    'module.exports = () => "head";',
    "unavailable",
  ],
  [
    "the same file",
    ...Array<string>(2).fill(
      'module.exports = () => require("node:fs").readFileSync(__dirname + "/dist/text", "utf8");',
    ),
    "ready",
  ],
] as const)
  test(`Changes shows no head page for a page of a Vite base that throws only when it loaded ${name}`, async (context) => {
    const theme = "tools/theme.cjs";
    const root = await project(context, {
      [theme]: base!,
      "src/late.mockup.ts": page("late()", 'import { late } from "late";'),
    });
    for (const [file, text] of Object.entries({
      [theme]: head!,
      "tools/dist/text": "head",
      "src/node_modules/late/package.json": "{}",
      "src/node_modules/late/index.js": `exports.late = () =>
        require("lab-local").label + require("../../../${theme}")();`,
    }))
      await write(root, file, text);
    const { code, stderr } = await command(root, "build", []).result;
    assert.equal(code, 0, stderr);
    const index = path.join(root, "mokly-static/mokly-viewer/index.json");
    const { changesStatus, pages } = JSON.parse(
      await fs.readFile(index, "utf8"),
    ) as {
      changesStatus: string;
      pages: { path: string; changes?: { kind: string } }[];
    };
    assert.equal(changesStatus, status, stderr);
    const late = pages.find((page) => page.path === "late");
    const html = path.join(
      root,
      "mokly-static/static/mokly-generated/late/index.html",
    );
    assert.match(await fs.readFile(html, "utf8"), /buildhead/u);
    assert.equal(
      late!.changes?.kind,
      status === "ready" ? "unmodified" : undefined,
    );
    assert.equal(/base fails/u.test(stderr), status === "unavailable", stderr);
  });

test("Serve ends the use of an ignored build on the base when its package changes, and uses it again after that", async (context) => {
  const root = await project(context);
  await withSetupWatch(context, root, async ({ change, publish }) => {
    assert.equal(await change("build"), "unmodified");
    let edit = 0;
    for (const [file, text, expected] of [
      [source, "second", "unavailable"],
      [source, "first", "unmodified"],
      [rules, "node_modules\n", "unavailable"],
      [rules, "node_modules\ndist\n", "unmodified"],
    ] as const) {
      await publish(async () => {
        await write(root, file, text);
        await write(root, "src/other.mockup.ts", page(String(++edit)));
      });
      assert.equal(await change("build"), expected, `${file}: ${text}`);
    }
  });
});
