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
import { manifest, testReuse } from "./helpers/ordered_capture.js";
import type { Lookup } from "./helpers/ordered_capture.js";

type Reference = string | [name: string, reference: string];

/** A Yarn PnP state whose project depends on `chosen`. The locations name all packages. */
function pnp(
  reference: Reference,
  packages: Record<string, Record<string, string>>,
  state: object = {},
): Record<string, string> {
  return {
    ".pnp.data.json": manifest({
      enableTopLevelFallback: true,
      packageRegistryData: [
        [null, [[null, information("./", [["chosen", reference]])]]],
        ...Object.entries(packages).map(([name, locations]) => [
          name,
          Object.entries(locations).map(([version, location]) => [
            version,
            information(location, []),
          ]),
        ]),
      ],
      ...state,
    }),
  };
}

function information(location: string, dependencies: [string, Reference][]) {
  return { packageLocation: location, packageDependencies: dependencies };
}

/** A folder whose main file is absent. */
const folder = (directory: string) => ({
  [`${directory}/package.json`]: manifest({ main: "./lib/main" }),
  [`${directory}/index.js`]: "",
  [`${directory}/lib/other.js`]: "",
});

const lookups: Lookup[] = [
  {
    name: "the main file of a PnP package",
    files: {
      "entry.mjs": 'import "chosen";',
      ...pnp("one", { chosen: { one: "./one/", two: "./two/" } }),
      ...folder("one"),
      ...folder("two"),
    },
    selected: "one/index.js",
    unrelated: ["one/lib/new.js", "two/lib/main.js"],
    earlier: "one/lib/main.js",
  },
  {
    name: "a file beside a folder in a PnP package",
    files: {
      "entry.mjs": 'import "chosen/lib/value";',
      ...pnp(["actual", "one"], { actual: { one: "./one/" } }),
      "one/package.json": manifest({ name: "actual" }),
      "one/lib/value/index.js": "",
    },
    selected: "one/lib/value/index.js",
    unrelated: ["one/lib/new.js", "one/lib/value.txt"],
    earlier: "one/lib/value.js",
  },
  {
    name: "a package folder for a file that PnP ignores",
    files: {
      "entry.mjs": 'import "./ignored/import.mjs";',
      "ignored/import.mjs": 'import "chosen/value";',
      ...pnp(
        "one",
        { chosen: { one: "./one/" } },
        { ignorePatternData: "^ignored" },
      ),
      ...folder("node_modules/chosen/value"),
      "one/value.js": "",
    },
    selected: "node_modules/chosen/value/index.js",
    unrelated: ["node_modules/chosen/value/lib/new.js"],
    earlier: "node_modules/chosen/value/lib/main.js",
  },
];

for (const lookup of lookups) testReuse(lookup);

test("an archive that a compile does not use can leave", async (context) => {
  const root = await nativeRoot(context);
  const archive = path.join(root, "cache/chosen.zip");
  const files: Record<string, string> = {
    "entry.mjs": 'import "./app/import.mjs";',
    "app/import.mjs": 'import "chosen";',
    ...pnp("archive", {
      chosen: {
        archive: "./cache/chosen.zip/node_modules/chosen/",
        one: "./one/",
      },
    }),
    ...folder("one"),
  };
  const state = JSON.parse(files[".pnp.data.json"]!);
  state.packageRegistryData.push([
    "app",
    [["app", information("./app/", [["chosen", "one"]])]],
  ]);
  files[".pnp.data.json"] = JSON.stringify(state);
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  await write(archive, "");
  const params = nativeParams(root);
  const { generation, result } = await bundle(params, build);
  assert.ok(moduleNames(result).includes("one/index.js"));
  await fs.rm(archive);
  assert.equal((await reuse([generation], params))?.id, generation.id);
});

test("a dangling manifest of an unused PnP package keeps the reuse", async (context) => {
  const root = await nativeRoot(context);
  const files = {
    "entry.mjs": 'import "chosen";',
    ...pnp(
      "one",
      { chosen: { one: "./one/", two: "./two/" } },
      { fallbackPool: [["chosen", "two"]] },
    ),
    "one/index.js": "",
    "two/index.js": "",
  };
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  await fs.symlink("missing.json", path.join(root, "two/package.json"), "file");
  const params = nativeParams(root);
  const { generation, result } = await bundle(params, build);
  assert.ok(moduleNames(result).includes("one/index.js"));
  assert.equal((await reuse([generation], params))?.id, generation.id);
  await write(path.join(root, "two/missing.json"), manifest({ main: "./new" }));
  assert.equal(await reuse([generation], params), undefined);
});

test("the evidence leaves out an archive that Yarn shows as a folder", async (context) => {
  const root = await nativeRoot(context);
  const archived = "cache/chosen.zip/node_modules/chosen";
  const files = {
    "entry.mjs": 'import "chosen";',
    ...pnp(
      "one",
      { chosen: { one: "./one/", archived: `./${archived}/` } },
      { fallbackPool: [["chosen", "archived"]] },
    ),
    "one/index.js": "",
    ...folder(archived),
  };
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const params = nativeParams(root);
  const { generation, result } = await bundle(params, build);
  const { complete, inputs } = result.compiled.reuseEvidence;
  assert.ok(complete);
  const archive = path.join(root, "cache");
  assert.ok(!Object.keys(inputs).some((file) => file.startsWith(archive)));
  await write(path.join(root, archived, "lib/main.js"), "");
  assert.equal((await reuse([generation], params))?.id, generation.id);
});

test("the evidence follows a virtual package in its folder on disk", async (context) => {
  const root = await nativeRoot(context);
  const files = {
    "entry.mjs": 'import "chosen";',
    ...pnp(
      "one",
      {
        chosen: {
          one: "./one/",
          virtual: "./.yarn/__virtual__/chosen-virtual-1/1/packages/two/",
        },
      },
      { fallbackPool: [["chosen", "virtual"]] },
    ),
    "one/index.js": "",
    ...folder("packages/two"),
  };
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const params = nativeParams(root);
  const { generation, result } = await bundle(params, build);
  assert.ok(result.compiled.reuseEvidence.complete);
  await write(path.join(root, "packages/two/lib/new.js"), "");
  assert.equal((await reuse([generation], params))?.id, generation.id);
  await write(path.join(root, "packages/two/lib/main.js"), "");
  assert.equal(await reuse([generation], params), undefined);
});
