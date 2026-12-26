import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { manifest, testReuse, testWindow } from "./helpers/ordered_capture.js";
import type { Lookup } from "./helpers/ordered_capture.js";

/** A folder whose main file is absent, with another file beside that place. */
const folder = (specifier: string, value = "value") => ({
  "entry.mjs": `import ${JSON.stringify(specifier)};`,
  [`${value}/package.json`]: manifest({ main: "./lib/main" }),
  [`${value}/index.js`]: "",
  [`${value}/lib/other.js`]: "",
});
const besideMain = ["value/lib/new.js", "value/lib/main.txt"];

const lookups: Lookup[] = [
  {
    name: "the main file of a relative folder",
    files: folder("./value"),
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "the main file of a folder with a slash",
    files: { ...folder("./value/"), "value.js": "" },
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "a TypeScript file of a JavaScript main file",
    files: {
      ...folder("./value"),
      "value/package.json": manifest({ main: "./lib/main.js" }),
    },
    selected: "value/index.js",
    unrelated: ["value/lib/new.ts"],
    earlier: "value/lib/main.ts",
  },
  {
    name: "the index of a main folder",
    files: { ...folder("./value"), "value/lib/main/other.js": "" },
    selected: "value/index.js",
    unrelated: ["value/lib/main/new.js", "value/lib/new.js"],
    earlier: "value/lib/main/index.js",
  },
  {
    name: "an earlier main field",
    files: {
      "entry.mjs": 'import "./value";',
      "value/package.json": manifest({
        module: "./one/value.js",
        main: "./two/value.js",
      }),
      "value/one/other.js": "",
      "value/two/value.js": "",
    },
    selected: "value/two/value.js",
    unrelated: ["value/one/new.js"],
    earlier: "value/one/value.js",
    resolution: { mainFields: ["module", "main"] },
  },
  {
    name: "the main file of a `paths` folder",
    files: {
      ...folder("@value"),
      "tsconfig.json": manifest({
        compilerOptions: { paths: { "@value": ["./value"] } },
      }),
    },
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "the main file of a `baseUrl` folder",
    files: {
      ...folder("value"),
      "tsconfig.json": manifest({ compilerOptions: { baseUrl: "." } }),
    },
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "the main file of an aliased folder",
    files: folder("shortcut"),
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
    resolution: { aliases: { shortcut: "./value" } },
  },
  {
    name: "the main file of a linked folder",
    files: { ...folder("./linked", "value"), "kept.js": "" },
    links: { linked: "value" },
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "the main file of a folder in a package",
    files: {
      ...folder("chosen/value", "node_modules/chosen/value"),
      "node_modules/chosen/package.json": manifest({ name: "chosen" }),
    },
    selected: "node_modules/chosen/value/index.js",
    unrelated: ["node_modules/chosen/value/lib/new.js"],
    earlier: "node_modules/chosen/value/lib/main.js",
  },
  {
    name: "the main file of an absolute `paths` folder with a slash",
    files: {
      ...folder("@/value/"),
      "value.js": "",
      "tsconfig.json": manifest({
        compilerOptions: { paths: { "@/*": ["${configDir}/*"] } },
      }),
    },
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "a folder with the name of a main file",
    files: {
      "entry.mjs": 'import "./value";',
      "value/package.json": manifest({ main: "./lib/main" }),
      "value/lib/main.js": "",
    },
    selected: "value/lib/main.js",
    unrelated: ["value/lib/main/new.js", "value/lib/main.ts/new.js"],
    earlier: "value/lib/main.tsx",
  },
  {
    name: "a written path through a folder that is not there",
    files: (root) => ({
      ...folder("@value"),
      "decoy/index.js": "",
      "tsconfig.json": manifest({
        compilerOptions: {
          paths: { "@value": [`${root}/none/../decoy`, "./value"] },
        },
      }),
    }),
    // Windows cleans the path before it opens the folder.
    ...(path.sep === "/"
      ? {
          selected: "value/index.js",
          unrelated: besideMain,
          earlier: "value/lib/main.js",
        }
      : {
          selected: "decoy/index.js",
          unrelated: ["value/lib/main.js"],
          earlier: "decoy.js",
        }),
  },
  {
    name: "a written path that leaves a folder again",
    files: (root) => ({
      ...folder("@value"),
      "decoy/index.js": "",
      "tsconfig.json": manifest({
        compilerOptions: {
          paths: { "@value": [`${root}/value/lib/..`, "./decoy"] },
        },
      }),
    }),
    selected: "value/index.js",
    unrelated: besideMain,
    earlier: "value/lib/main.js",
  },
  {
    name: "a repeated main field whose first value is no string",
    files: {
      ...folder("./value"),
      "value/package.json":
        '{"main":null,"main":"./lib/main","module":"./part/value"}',
      "value/lib/main.js": "",
      "value/part/other.js": "",
    },
    selected: "value/index.js",
    unrelated: ["value/lib/main.ts"],
    earlier: "value/part/value.js",
  },
  {
    name: "an unused folder of `paths`",
    files: {
      ...folder("@value"),
      "present.js": "",
      "tsconfig.json": manifest({
        compilerOptions: { paths: { "@value": ["./present", "./value"] } },
      }),
    },
    selected: "present.js",
    unrelated: ["value/lib/main.js"],
    earlier: "present.ts",
  },
];

for (const lookup of lookups) testReuse(lookup);
testWindow(lookups[0]!, "./value");

test("a listed file with two spellings ends the lookup", async (context) => {
  const root = await nativeRoot(context);
  const theme = path.join(root, "styles/theme");
  await write(
    path.join(root, "entry.mjs"),
    'import "./styles/main.style"; import "./styles/theme/part";',
  );
  await write(path.join(root, "styles/main.style"), '@import "theme/variant";');
  await write(path.join(theme, "part.js"), "");
  await write(path.join(theme, "variant.style"), "");
  await write(path.join(theme, "VARIANT.STYLE"), "");
  const main = manifest({ main: "./lib/main" });
  await write(path.join(root, "other/variant/package.json"), main);
  await write(path.join(root, "other/variant/lib/new.style"), "");
  await write(
    path.join(root, "tsconfig.json"),
    manifest({ compilerOptions: { paths: { "theme/*": ["./other/*"] } } }),
  );
  const params = nativeParams(
    root,
    {},
    { loaders: { ".style": "css" }, resolveExtensions: [".style", ".js"] },
  );
  const { generation, result } = await bundle(params, build);
  assert.equal(result.compiled.reuseEvidence.inputs[theme]?.kind, "directory");
  assert.equal((await reuse([generation], params))?.id, generation.id);
  await write(path.join(root, "other/variant/lib/main.style"), "");
  assert.equal((await reuse([generation], params))?.id, generation.id);
});

test("a folder that hides the main file keeps the later files in the evidence", async (context) => {
  const root = await nativeRoot(context);
  const lib = path.join(root, "value/lib");
  await write(path.join(root, "entry.mjs"), 'import "./value";');
  const main = manifest({ main: "./lib/main.js" });
  await write(path.join(root, "value/package.json"), main);
  await write(path.join(root, "value/index.js"), "");
  // esbuild takes the entry of a name that the file system lists last.
  const file = () => fs.writeFile(path.join(lib, "main.js"), "");
  const folder = () => fs.mkdir(path.join(lib, "MAIN.JS"));
  let last: string | undefined;
  for (const steps of [
    [file, folder],
    [folder, file],
  ]) {
    await fs.rm(lib, { recursive: true, force: true });
    await fs.mkdir(lib);
    try {
      for (const step of steps) await step();
    } catch {
      // Only a file system that separates letter case holds both entries.
      return;
    }
    for await (const entry of await fs.opendir(lib)) last = entry.name;
    if (last === "MAIN.JS") break;
  }
  if (last !== "MAIN.JS") return;
  const params = nativeParams(root);
  const { generation, result } = await bundle(params, build);
  assert.ok(moduleNames(result).includes("value/index.js"));
  assert.equal((await reuse([generation], params))?.id, generation.id);
  await write(path.join(lib, "main.ts"), "");
  assert.equal((await reuse([generation], params))?.id, undefined);
  const fresh = moduleNames((await bundle(params, build)).result);
  assert.ok(fresh.includes("value/lib/main.ts"), fresh.join());
});
