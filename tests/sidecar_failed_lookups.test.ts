import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import {
  digestStates,
  failedLookups,
} from "../packages/mokly/src/sidecar/failed-lookups.js";
import { fileState } from "../packages/mokly/src/sidecar/file-states.js";
import { missingImports } from "../packages/mokly/src/sidecar/missing-imports.js";
import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";

import { nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

type Lookups = Record<string, string | null>;

/** The error text and the lookups of a request that must fail. */
async function failure(request: Promise<unknown>) {
  const error = await request.then(
    () => assert.fail("the request must fail"),
    (error: Error & { lookups?: Lookups }) => error,
  );
  return { message: error.message, lookups: error.lookups ?? {} };
}

async function project(context: TestContext, files: Record<string, string>) {
  const root = await nativeRoot(context);
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const moduleResolution = {
    ...bundleParams().moduleResolution,
    aliases: { aliased: "old" },
    packageRoots: [root],
  };
  const bundle = (compiler: { vite?: true } = {}) =>
    sidecar.call(
      "bundle",
      bundleParams({
        sourceRoot: root,
        entryFiles: ["app/entry.ts"],
        parts: [{}],
        storiesFiles: [],
        moduleResolution,
        ...compiler,
      }),
    );
  const css = () =>
    sidecar.call(
      "processCss",
      cssParams({
        sourceRoot: root,
        postcss: "config/postcss.mjs",
        sourcePath: "app/view.css",
        text: "a{}",
        moduleResolution,
      }),
    );
  return { root, bundle, css };
}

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
      "rules/bad.txt": "bad",
    });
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

for (const [name, module, repairs] of [
  [
    "a file that a plugin rejects",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      if (fs.readFileSync(rules + "present.txt", "utf8") !== "good")
        throw new Error("rejected");
    }}]};`,
    ["rules/present.txt"],
  ],
  [
    "a file that a plugin misses",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      try {
        fs.readFileSync(rules + "gone.txt");
      } catch (cause) {
        throw new Error("no rules", { cause });
      }
    }}]};`,
    ["rules/gone.txt"],
  ],
  [
    "a file that a plugin misses below the working directory",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      fs.readFileSync("rules/gone.txt");
    }}]};`,
    ["rules/gone.txt"],
  ],
  [
    "a computed module that a plugin misses",
    `export default {plugins: [{postcssPlugin: "rules", Once() {
      createRequire(import.meta.url)("../rules/" + ["gone"].join() + ".json");
    }}]};`,
    ["rules/gone.json"],
  ],
  [
    "a computed import that a plugin misses",
    `export default {plugins: [{postcssPlugin: "rules", async Once() {
      await import(["../rules/gone.mjs"].join());
    }}]};`,
    ["rules/gone.mjs"],
  ],
  [
    "the files that a plugin reported before its failure",
    `export default {plugins: [{postcssPlugin: "rules", Once(_, {result}) {
      result.messages.push({type: "dependency", file: rules + "gone.txt"});
      result.messages.push({type: "dir-dependency", dir: rules + "new"});
      throw new Error("rejected");
    }}]};`,
    ["rules/gone.txt", "rules/new"],
  ],
  [
    "a module that the configuration misses",
    'import "../plugins/gone.mjs"; export default {plugins: []};',
    ["plugins/gone.mjs", "plugins/gone.mts"],
  ],
  [
    "a module that the configuration cannot run",
    'import "../plugins/broken.mjs"; export default {plugins: []};',
    ["plugins/broken.mjs"],
  ],
  [
    "a plugin that is not installed",
    "export default {plugins: {fresh: {}}};",
    ["node_modules/fresh/package.json", "node_modules/fresh/index.js"],
  ],
] as const)
  test(`a failed PostCSS request names ${name}`, async (context) => {
    const { root, css } = await project(context, {
      "app/view.css": "a{}",
      "rules/present.txt": "bad",
      "plugins/broken.mjs": 'throw new Error("broken");',
      "config/postcss.mjs": `import fs from "node:fs";
        import { createRequire } from "node:module";
        const rules = import.meta.dirname + "/../rules/";
        ${module}`,
    });
    const { lookups } = await failure(css());
    for (const file of ["config/postcss.mjs", ...repairs])
      assert.equal(
        lookups[file],
        fileState(path.join(root, file)) ?? null,
        file,
      );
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
});
