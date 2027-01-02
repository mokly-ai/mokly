import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";
import { git } from "./helpers/static_changes.js";

const source = "packages/local/lib.js";
const rules = ".gitignore";
const page = (expression: string, imports = "") => `${imports}
  import { definePage } from "@mokly/mokly";
  export const page = definePage({ title: "Page", description: "",
    render: () => "<!doctype html><html><head></head><body>" + ${expression} + "</body></html>",
  });`;

test("Serve ends the use of an ignored build on the base when its package changes, and uses it again after that", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": JSON.stringify({
      roots: [{ dir: "src" }],
      compiler: "vite",
      review: { base: "fixture-base" },
    }),
    "vite.config.mjs": "export default {};",
    [rules]: "node_modules\ndist\n",
    [source]: "first",
    "packages/local/package.json":
      '{ "name": "lab-local", "main": "dist/index.js" }',
    "src/build.mockup.ts": page("label", 'import { label } from "reader";'),
    "src/other.mockup.ts": page("0"),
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

  const files = {
    "packages/local/dist/index.js": 'exports.label = "build";',
    "src/node_modules/reader/package.json": "{}",
    "src/node_modules/reader/index.js":
      'module.exports = require("lab-local");',
  };
  for (const [file, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await fs.writeFile(path.join(root, file), text);
  }
  await withSetupWatch(context, root, async ({ change, publish, write }) => {
    assert.equal(await change("build"), "unmodified");
    let edit = 0;
    for (const [file, text, expected] of [
      [source, "second", "unavailable"],
      [source, "first", "unmodified"],
      [rules, "node_modules\n", "unavailable"],
      [rules, "node_modules\ndist\n", "unmodified"],
    ] as const) {
      await publish(async () => {
        await write(file, text);
        await write("src/other.mockup.ts", page(String(++edit)));
      });
      assert.equal(await change("build"), expected, `${file}: ${text}`);
    }
  });
});
