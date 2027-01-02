import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

const shows = (name: string, text: string) =>
  `globalThis.shown = { ...globalThis.shown, ${name}: "${text}" };`;

/** A page with the same source on both sides, which shows what a module of `NODE_OPTIONS` gave. */
const page = (name: string) => `import { definePage } from "@mokly/mokly";
export const page = definePage({ title: "Home", description: "", render: () =>
  "<!doctype html><html><head><title>Home</title></head><body>" +
  globalThis.shown?.${name} + "</body></html>" });`;

const names = [
  "added",
  "fixed",
  "gone",
  "ignored",
  "own",
  "required",
  "workspace",
];

const files = (side: string) => ({
  ...Object.fromEntries(
    names.map((name) => [`src/${name}.mockup.ts`, page(name)]),
  ),
  // These modules and the loader import packages, which the base sources do not have.
  "own.mjs": `import { register } from "node:module";
    import "installed"; import "@fixture/workspace";
    register("./tools/hooks.mjs", import.meta.url);
    ${shows("own", "both")}`,
  "required.cjs": `require("installed"); ${shows("required", "both")}`,
  "tools/hooks.mjs":
    'import "installed"; export const resolve = (name, context, next) => next(name, context);',
  "tools/loader.mjs": `import "installed";
    export const resolve = (name, context, next) => next(name, context);`,
  "workspace/package.json": '{"exports":"./index.mjs"}',
  "workspace/index.mjs": `import "installed"; ${shows("workspace", side)}`,
  "fixed.mjs": `import "installed"; ${shows("fixed", side)}`,
  "gone.cjs":
    side === "base" ? 'require("gone");' : shows("gone", "working tree"),
});

test("a base loads its own modules of NODE_OPTIONS with the installed packages", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": '{"roots":[{"dir":"src"}],"review":{"base":"base"}}',
    ".gitignore": "node_modules\n.context/\nmade/\n",
    ...files("base"),
  });
  for (const args of [
    ["init", "-q"],
    ["config", "user.name", "Mokly Test"],
    ["config", "user.email", "test@example.com"],
    ["add", "."],
    ["commit", "-qm", "base"],
    ["branch", "base"],
  ])
    await git(root, ...args);
  const packages = await fs.realpath(path.join(root, "node_modules"));
  await fs.rm(path.join(root, "node_modules"));
  for (const [file, text] of Object.entries({
    ...files("head"),
    "added.mjs": shows("added", "head"),
    "made/ignored.mjs": shows("ignored", "both"),
    "node_modules/installed/package.json":
      '{"exports":{"import":"./i.mjs","require":"./r.cjs"}}',
    "node_modules/installed/i.mjs": "",
    "node_modules/installed/r.cjs": "",
  }))
    await write(root, file, text);
  for (const [name, target] of [
    ["@mokly", path.join(packages, "@mokly")],
    ["@fixture/workspace", path.join(root, "workspace")],
  ] as const) {
    const link = path.join(root, "node_modules", name);
    await fs.mkdir(path.dirname(link), { recursive: true });
    await fs.symlink(target, link, "junction");
  }
  const at = (name: string) => pathToFileURL(path.join(root, name)).href;
  const changes = async (...options: string[]) => {
    const { index, stderr } = await build(
      root,
      ["--sidecars=1"],
      "rich",
      undefined,
      { NODE_OPTIONS: options.join(" ") },
    );
    assert.equal(index.changesStatus, "ready", stderr);
    return Object.fromEntries(
      index.pages.map(({ path, changes }) => [
        path,
        changes?.status === "ready" && changes.kind,
      ]),
    );
  };
  const fixed = `--import=${at("fixed.mjs")}`;
  assert.deepEqual(
    await changes(
      "--require=./required.cjs",
      "--loader ./tools/loader.mjs",
      "--import=./own.mjs",
      "--import ./added.mjs",
      "--import=./made/ignored.mjs",
      fixed,
    ),
    {
      added: "changed",
      fixed: "changed",
      gone: "unmodified",
      ignored: "unmodified",

      own: "unmodified",
      required: "unmodified",
      workspace: "changed",
    },
  );
  // The base cannot load its own file, so this name keeps the file of the working tree.
  // The base still has no module that its commit lacks.
  const gone = `--require=${path.join(root, "gone.cjs").replaceAll("\\", "/")}`;
  const added = `--import=${at("added.mjs")}`;
  const kinds = await changes(gone, "--require=./required.cjs", added);
  assert.equal(kinds["added"], "changed");
  assert.equal(kinds["gone"], "unmodified");
  assert.equal(kinds["required"], "unmodified");
});
