import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { baseFile } from "../packages/mokly/dist/sidecar/preload-addresses.js";

import { consumer } from "./helpers/mokly_serve.js";
import { build, git, write } from "./helpers/static_changes.js";

/** A module that Node loads first, and that the pages can see. */
const preload = (name: string) =>
  `globalThis.preloads = [...(globalThis.preloads ?? []), "${name}"];`;

/** A page that shows the preloads whose name starts with `prefix`. */
const page = (side: string, prefix: string) => `// ${side}
import { definePage } from "@mokly/mokly";
export const page = definePage({ title: "Home", description: "", render: () =>
  "<!doctype html><html><head><title>Home</title></head><body>" +
  globalThis.preloads.filter((name) => name.startsWith("${prefix}")).join() +
  "</body></html>" });`;

test("Changes compares a project whose NODE_OPTIONS names packages and repository files", async (context) => {
  const files = (side: string) => ({
    "src/installed.mockup.ts": page(side, "installed"),
    "src/local.mockup.ts": page(side, "local"),
    "local.mjs": preload(`local ${side}`),
    "resolve.mjs": `import { registerHooks } from "node:module";
      const url = new URL("local.mjs", import.meta.url).href;
      registerHooks({ resolve: (name, context, next) =>
        name === "hooks" ? { url, shortCircuit: true } : next(name, context) });`,
    "packages/hooks/package.json": '{"name":"@fixture/hooks","main":"i.cjs"}',
    "packages/hooks/i.cjs": preload(`local package ${side}`),
  });
  const root = await consumer(context, {
    "mokly.config.json": '{"roots":[{"dir":"src"}],"review":{"base":"base"}}',
    ".gitignore": "node_modules\n.context/\n",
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
    "node_modules/hooks/package.json":
      '{"exports":{".":{"import":"./i.mjs","require":"./r.cjs"},"./loader":"./loader.mjs"}}',
    "node_modules/hooks/i.mjs": preload("installed import"),
    "node_modules/hooks/r.cjs": preload("installed require"),
    "node_modules/hooks/loader.mjs":
      "export const resolve = (name, context, next) => next(name, context);",
  }))
    await write(root, file, text);
  for (const [name, target] of [
    ["@mokly", path.join(packages, "@mokly")],
    ["@fixture/hooks", path.join(root, "packages/hooks")],
  ] as const) {
    const link = path.join(root, "node_modules", name);
    await fs.mkdir(path.dirname(link), { recursive: true });
    await fs.symlink(target, link, "junction");
  }
  for (const NODE_OPTIONS of [
    '--import=hooks -r "hooks" --loader hooks/loader --import ./local.mjs --require=@fixture/hooks',
    // Here the project answers the name itself, and not with its installed package.
    "--import ./resolve.mjs --import=hooks",
  ]) {
    const { index, stderr } = await build(
      root,
      ["--sidecars=1"],
      "rich",
      undefined,
      { NODE_OPTIONS },
    );
    assert.equal(index.changesStatus, "ready", stderr);
    assert.deepEqual(
      index.pages.map(({ path, changes }) => [
        path,
        changes?.status === "ready" && changes.kind,
      ]),
      [
        ["installed", "unmodified"],
        ["local", "changed"],
      ],
    );
  }
});

test("a base loads its own copy of a repository file and the installed file of a package", () => {
  for (const [paths, root, base] of [
    [path.posix, "/repo", "/cache/data"],
    [path.win32, "C:\\repo", "D:\\cache\\data"],
  ] as const) {
    const at = (...names: string[]) => paths.join(root, ...names);
    for (const [file, expected] of [
      [at("packages", "hooks.mjs"), paths.join(base, "packages", "hooks.mjs")],
      [at("..hooks.mjs"), paths.join(base, "..hooks.mjs")],
      [at("node_modules", "a", "i.js"), at("node_modules", "a", "i.js")],
      [at("..", "repo-hooks.mjs"), at("..", "repo-hooks.mjs")],
    ] as const)
      assert.equal(baseFile(root, base, file, paths), expected);
  }
});
