import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import {
  digestStates,
  failedLookups,
  recordFailedReads,
} from "../packages/mokly/src/sidecar/failed-lookups.js";
import { fileState } from "../packages/mokly/src/sidecar/file-states.js";
import { missingImports } from "../packages/mokly/src/sidecar/missing-imports.js";
import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { viteLookups } from "../packages/mokly/src/sidecar/vite-failed-lookups.js";
import type { ViteInputs } from "../packages/mokly/src/sidecar/vite-plugin.js";

import { failure, project } from "./helpers/failed_lookups.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams } from "./helpers/sidecar.js";

for (const [name, specifier, repairs] of [
  [
    "a file or a folder",
    "../lib/new/gone",
    [
      "lib/new/gone.ts",
      "lib/new/gone.css",
      "lib/new/gone/index.tsx",
      "lib/new/gone/package.json",
    ],
  ],
  ["the source of a JavaScript name", "../lib/gone.js", ["lib/gone.ts"]],
  ["a file without its query", "../lib/gone.svg?raw", ["lib/gone.svg"]],
  [
    "a tsconfig target",
    "@lib/gone",
    ["lib/new/gone.ts", "app/tsconfig.json", "app/jsconfig.json"],
  ],
  [
    "a package",
    "fresh/theme",
    [
      "node_modules/fresh/package.json",
      "node_modules/fresh/theme.js",
      "app/node_modules/fresh/theme/index.js",
    ],
  ],
  [
    "the target of a package export",
    "old/part",
    ["node_modules/old/dist/part.js", "node_modules/old/package.json"],
  ],
  [
    "the target of a package of an alias",
    "aliased/part",
    ["node_modules/old/dist/part.js"],
  ],
  ["the main file of a package", "main", ["node_modules/main/dist/index.js"]],
  ["the target of a package import", "#part", ["lib/part.ts", "package.json"]],
  [
    "the package of a package import",
    "#fresh",
    ["node_modules/fresh/package.json", "node_modules/fresh/index.js"],
  ],
] as const)
  test(`a failed bundle names ${name}`, async (context) => {
    const { root, bundle } = await project(context, {
      "package.json":
        '{"name":"app","imports":{"#part":"./lib/part.ts","#fresh":"fresh"}}',
      "tsconfig.json":
        '{"compilerOptions":{"paths":{"@lib/*":["./lib/new/*"]}}}',
      "app/entry.ts": 'import "./middle.js";',
      "app/middle.ts": `import ${JSON.stringify(specifier)};`,
      "node_modules/old/package.json":
        '{"name":"old","exports":{"./part":{"import":"./dist/part.js"}}}',
      "node_modules/main/package.json":
        '{"name":"main","main":"./dist/index.js"}',
    });
    const { message, lookups } = await failure(bundle());
    assert.match(message, /^app\/middle\.ts:1:8: Could not resolve/);
    for (const file of ["app/entry.ts", "app/middle.ts", ...repairs])
      assert.equal(
        lookups[file],
        fileState(path.join(root, file)) ?? null,
        file,
      );
    for (const file of Object.keys(lookups))
      assert.ok(!path.isAbsolute(file) && !file.startsWith(".."), file);
  });

test("a failed bundle names the modules that it read", async (context) => {
  const { root, bundle } = await project(context, {
    "app/entry.ts": 'export { value } from "../lib/broken";',
    "lib/broken.ts": "export const value = = 1;",
  });
  const { lookups } = await failure(bundle());
  assert.deepEqual(lookups, {
    "app/entry.ts": fileState(path.join(root, "app/entry.ts")),
    "lib/broken.ts": fileState(path.join(root, "lib/broken.ts")),
  });
});

for (const [name, config, files] of [
  ["the modules that it read", "export default {};", ["lib/broken.ts"]],
  [
    "the module that its config cannot run",
    'import "./tools/broken"; export default {};',
    ["vite.config.ts", "tools/broken.ts"],
  ],
  [
    "the module that its config misses",
    'import "./tools/gone"; export default {};',
    ["vite.config.ts", "tools/gone.ts"],
  ],
  [
    "the link that its config follows",
    'import "./tools/link"; export default {};',
    ["tools/link.ts", "tools/broken.ts"],
  ],
  [
    "the PostCSS configuration that it cannot read",
    'export default { css: { postcss: import.meta.dirname + "/tools/postcss" } };',
    ["tools/postcss/.postcssrc.json"],
  ],
  [
    "the file that a failed plugin reported",
    `export default { plugins: [{ name: "rules", transform() {
      this.addWatchFile(import.meta.dirname + "/rules/bad.txt");
      throw new Error("rejected");
    } }] };`,
    ["rules/bad.txt"],
  ],
] as const)
  test(`a failed Vite bundle names ${name}`, async (context) => {
    const { root, bundle } = await project(context, {
      "vite.config.ts": config,
      "app/entry.ts": 'export { value } from "../lib/broken";',
      "lib/broken.ts": "export const value = = 1;",
      "tools/broken.ts": 'throw new Error("broken");',
      "tools/postcss/.postcssrc.json": "{",
      "rules/bad.txt": "bad",
    });
    await fs.symlink("broken.ts", path.join(root, "tools/link.ts"));
    await fs.symlink(
      path.resolve("node_modules"),
      path.join(root, "node_modules"),
    );
    const { lookups } = await failure(bundle({ vite: true }));
    for (const file of files)
      assert.equal(
        lookups[file],
        fileState(path.join(root, file)) ?? null,
        file,
      );
  });

test("a failed Vite bundle names the links on the way to its Storybook folder", async (context) => {
  const { root, bundle } = await project(context, {
    "app/entry.ts": "export {};",
    "store/broken/main.ts": 'import "./gone.js"; export default {};',
  });
  const at = (file: string) => path.join(root, file);
  await link(at("links/current"), at("book"));
  await link(at("store/broken"), at("links/current"));
  // No file system reads a name of this length.
  await link(at("x".repeat(300)), at("links/unreadable"));
  await link(path.resolve("node_modules"), at("node_modules"));
  for (const other of ["store/broken", "links/unreadable"]) {
    const parts = [{ storybook: "book" }, { storybook: other }];
    const { lookups } = await failure(bundle({ vite: true, parts }));
    for (const file of ["book", "links/current"])
      assert.equal(lookups[file], null, `${file} beside ${other}`);
  }
});

test("a file that changed after its read has no state", async (context) => {
  const root = await nativeRoot(context);
  const file = path.join(root, "read.txt");
  await write(file, "good");
  const digest = (text: string) =>
    createHash("sha256").update(text).digest("hex");
  const states = async (value: string | null | undefined) =>
    (await digestStates([[file, value]])).get(file);
  assert.equal(await states(digest("good")), fileState(file));
  assert.equal(await states(undefined), fileState(file));
  assert.equal(await states(digest("bad")), null);
  assert.equal(await states(null), null);
  const gone = new Set<string>();
  const left = path.join(root, "gone.txt");
  const absent = path.join(root, "absent.txt");
  const reads = [file, left].map((name) => [name, digest("bad")] as const);
  await digestStates([...reads, [absent, null]], gone);
  assert.deepEqual([...gone], [left]);
});

test("many missing imports record the places of the first ones", async (context) => {
  const root = await nativeRoot(context);
  const paths = await ModulePaths.create(bundleParams({ sourceRoot: root }));
  const missing = missingImports(paths);
  for (let index = 0; index < 1000; index += 1)
    missing.record(`./gone${index}`, root);
  assert.equal(missing.files.get(path.join(root, "gone0.ts")), null);
  assert.ok(missing.files.size < 5000);
});

test("the files of a failure leave room for its message", async (context) => {
  const root = await nativeRoot(context);
  const paths = await ModulePaths.create(bundleParams({ sourceRoot: root }));
  const read = new Map<string, null>();
  for (let index = 0; index < 100_000; index += 1)
    read.set(path.join(root, `${index}${"x".repeat(200)}`), null);
  const text = JSON.stringify(failedLookups(paths, read));
  assert.ok(text.length > 1024 * 1024 && text.length < 16 * 1024 * 1024);
  const repair = path.join(root, "repair.txt");
  const lookups = failedLookups(
    paths,
    new Map(),
    [repair],
    new Set(read.keys()),
  );
  assert.equal(lookups["repair.txt"], null);
  assert.equal(lookups[`0${"x".repeat(200)}`], "gone");
});

test("a failure names its limited places and keeps the absent files below them exact", async (context) => {
  const root = await nativeRoot(context);
  const paths = await ModulePaths.create(bundleParams({ sourceRoot: root }));
  const at = (name: string) => path.join(root, name);
  for (const name of ["ui/a.js", "ui/b.js"]) paths.lookups.limit(at(name));
  for (const name of ["ui/a.js/index.js", "ui/b.js", "ui/c.js"])
    paths.lookups.vacancy(at(name));
  assert.deepEqual(failedLookups(paths, new Map()), {
    "ui/a.js/index.js": null,
    "ui/b.js": null,
    "ui/c.js": null,
    "ui/a.js": "limited",
  });
});

test("A Vite failure keeps a change that only one of its reads saw", async (context) => {
  const root = await nativeRoot(context);
  const old = createHash("sha256").update("old").digest("hex");
  for (const name of ["graph.txt", "request.txt", "same.txt"])
    await write(path.join(root, name), "new");
  const params = bundleParams({ sourceRoot: root });
  const [graph, request] = await Promise.all([
    ModulePaths.create(params),
    ModulePaths.create(params),
  ]);
  const at = (name: string) => path.join(root, name);
  await recordFailedReads(
    request,
    new Map([[at("request.txt"), new Set([old])]]),
  );
  request.lookups.files.add(at("graph.txt")).add(at("same.txt"));
  graph.lookups.files.add(at("request.txt")).add(at("same.txt"));
  const input = {
    paths: graph,
    files: new Map(),
    pluginInputs: new Map([[at("graph.txt"), old]]),
  } as unknown as ViteInputs;
  const lookups = await viteLookups([input], params, request);
  assert.equal(lookups["graph.txt"], null);
  assert.equal(lookups["request.txt"], null);
  assert.equal(lookups["same.txt"], fileState(at("same.txt")));
});
