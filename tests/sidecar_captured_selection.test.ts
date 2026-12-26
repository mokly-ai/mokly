import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { afterEvidence } from "./helpers/sidecar_capture.js";

interface Lookup {
  name: string;
  specifier: string;
  /** The module of a coherent compile. */
  selected: string;
  /** The module that esbuild selects while `selected` is away. */
  next: string;
  /** The entry that goes away, when it is not `selected`. */
  away?: string;
  /** The module name of `next`, when it is not its path. */
  nextName?: string;
  /** More files, which can look like earlier candidates. */
  files?: Record<string, string>;
  links?: Record<string, string>;
  form?: "import" | "require" | "style";
  resolution?: Partial<BundleParams["moduleResolution"]>;
}

const manifest = (value: object) => JSON.stringify(value);
const dependency = (name: string, fields: object = {}) => ({
  [`node_modules/${name}/package.json`]: manifest({ name, ...fields }),
});

const lookups: Lookup[] = [
  {
    name: "a relative path with an extension",
    specifier: "./area/value",
    selected: "area/value.ts",
    next: "area/value.js",
  },
  {
    name: "a configured extension order",
    specifier: "./area/value",
    selected: "area/value.js",
    next: "area/value.ts",
    resolution: { resolveExtensions: [".js", ".ts"] },
  },
  {
    name: "a JavaScript name of a TypeScript file",
    specifier: "./area/value.js",
    selected: "area/value.ts",
    next: "area/value.tsx",
  },
  {
    name: "a file beside a folder",
    specifier: "./area/value",
    selected: "area/value.js",
    next: "area/value/index.ts",
  },
  {
    name: "a folder without the file beside it",
    specifier: "./area/value/",
    selected: "area/value/index.ts",
    next: "area/value/index.js",
    files: { "area/value.ts": "" },
  },
  {
    name: "the main file of a folder",
    specifier: "./area/value",
    selected: "area/value/start.js",
    next: "area/value/index.ts",
    files: { "area/value/package.json": manifest({ main: "start" }) },
  },
  {
    name: "the main field of a package",
    specifier: "chosen",
    selected: "node_modules/chosen/main.js",
    next: "node_modules/chosen/module.js",
    files: dependency("chosen", { main: "main.js", module: "module.js" }),
  },
  {
    name: "a configured main field order",
    specifier: "chosen",
    selected: "node_modules/chosen/module.js",
    next: "node_modules/chosen/main.js",
    files: dependency("chosen", { main: "main.js", module: "module.js" }),
    resolution: { mainFields: ["module", "main"] },
  },
  {
    name: "a required package with only a module field",
    specifier: "chosen",
    form: "require",
    selected: "node_modules/chosen/index.js",
    next: "node_modules/chosen/index.json",
    files: {
      ...dependency("chosen", { module: "module.js" }),
      "node_modules/chosen/module.js": "",
    },
  },
  {
    name: "a package file whose installed order puts JavaScript first",
    specifier: "chosen/part",
    selected: "node_modules/chosen/part.js",
    next: "node_modules/chosen/part.ts",
    files: dependency("chosen"),
  },
  {
    name: "an active export and its TypeScript source",
    specifier: "chosen",
    selected: "node_modules/chosen/active.mjs",
    next: "node_modules/chosen/active.mts",
    files: {
      ...dependency("chosen", {
        exports: { browser: "./other.js", import: "./active.mjs" },
        main: "other.js",
      }),
      "node_modules/chosen/other.js": "",
    },
  },
  {
    name: "a folder export",
    specifier: "chosen/part/value",
    selected: "node_modules/chosen/out/value.js",
    next: "node_modules/chosen/out/value.ts",
    files: dependency("chosen", { exports: { "./part/": "./out/" } }),
  },
  {
    name: "a self reference before an installed copy",
    specifier: "own",
    selected: "out/own.js",
    next: "out/own.ts",
    files: {
      "package.json": manifest({ name: "own", exports: "./out/own.js" }),
      ...dependency("own"),
      "node_modules/own/index.js": "",
    },
  },
  {
    name: "a nearer package level",
    specifier: "chosen",
    selected: "area/node_modules/chosen/index.js",
    next: "node_modules/chosen/index.js",
  },
  {
    name: "a configured package root after the package levels",
    specifier: "chosen",
    selected: "node_modules/chosen/index.js",
    next: "extra/node_modules/chosen/index.js",
    nextName: "node_modules/.mokly-roots/1/chosen/index.js",
    resolution: { packageRoots: [".", "extra"] },
  },
  {
    name: "a stylesheet beside a style import before a package",
    specifier: "chosen",
    form: "style",
    selected: "area/chosen.style",
    next: "node_modules/chosen/index.style",
    resolution: {
      loaders: { ".style": "css" },
      resolveExtensions: [".js", ".style"],
    },
  },
  {
    name: "the main file of a package with null exports",
    specifier: "chosen",
    selected: "node_modules/chosen/main.js",
    next: "node_modules/chosen/index.js",
    files: dependency("chosen", { exports: null, main: "main.js" }),
  },
  {
    name: "a linked package",
    specifier: "chosen",
    selected: "store/chosen/index.js",
    next: "store/chosen/index.json",
    links: { "node_modules/chosen": "store/chosen" },
  },
  {
    name: "a paths target after a declaration target",
    specifier: "@/value",
    selected: "first/value.ts",
    next: "second/value.ts",
    files: {
      "tsconfig.json": manifest({
        compilerOptions: {
          paths: { "@/*": ["./types/*.d.ts", "./first/*", "./second/*"] },
        },
      }),
      "types/value.d.ts": "",
    },
  },
  {
    name: "a link at an exact paths target",
    specifier: "chosen",
    selected: "first/actual.ts",
    next: "second/value.ts",
    away: "first/value.ts",
    files: {
      "tsconfig.json": manifest({
        compilerOptions: {
          paths: { chosen: ["./first/value.ts", "./second/value.ts"] },
        },
      }),
    },
    links: { "first/value.ts": "first/actual.ts" },
  },
  {
    name: "a baseUrl file before a package",
    specifier: "chosen",
    selected: "area/chosen.ts",
    next: "node_modules/chosen/index.js",
    files: {
      "tsconfig.json": manifest({ compilerOptions: { baseUrl: "./area" } }),
    },
  },
  {
    name: "an alias of a relative path",
    specifier: "aliased",
    selected: "area/value.ts",
    next: "area/value.js",
    resolution: { aliases: { aliased: "./area/value" } },
  },
];

async function fixture(context: TestContext, lookup: Lookup) {
  const root = await nativeRoot(context);
  const word = { import: "import ", require: "require", style: "@import " };
  const name = JSON.stringify(lookup.specifier);
  const form = lookup.form ?? "import";
  const statement = word[form] + (form === "require" ? `(${name})` : name);
  const importer = lookup.specifier.startsWith("./")
    ? "entry.mjs"
    : `area/importer.${form === "style" ? "style" : "js"}`;
  const files = {
    [lookup.selected]: form === "style" ? "" : "{}",
    [lookup.next]: form === "style" ? "" : "{}",
    ...lookup.files,
    // Only this folder holds the import, so that a nearer package level exists.
    "entry.mjs": 'import "./area/importer";',
  };
  for (const [file, contents] of Object.entries({
    ...files,
    [importer]: `${statement};`,
  }))
    await write(path.join(root, file), contents);
  for (const [file, target] of Object.entries(lookup.links ?? {}))
    await link(
      path.join(root, target),
      path.join(root, file),
      path.extname(target) ? "file" : "junction",
    );
  return { root, params: nativeParams(root, {}, lookup.resolution) };
}

for (const lookup of lookups)
  test(`${lookup.name} keeps reuse until a captured file goes before the compile`, async (context) => {
    const { root, params } = await fixture(context, lookup);
    const coherent = await bundle(params, build);
    const modules = coherent.result.modules.map((module) => module.path);
    assert.ok(modules.includes(lookup.selected), modules.join());
    assert.equal(coherent.result.compiled.reuseEvidence.complete, true);
    assert.equal(
      (await reuse([coherent.generation], params))?.id,
      coherent.generation.id,
    );

    const selected = path.join(root, lookup.away ?? lookup.selected);
    const away = path.join(root, "away");
    const compile: typeof build = async (options) => {
      let moved = false;
      afterEvidence(options, async (args) => {
        if (args.path !== lookup.specifier || moved) return;
        moved = true;
        await fs.rename(selected, away);
      });
      try {
        return await build(options);
      } finally {
        await fs.rename(away, selected);
      }
    };
    const changed = await bundle(params, compile);
    const others = changed.result.modules.map((module) => module.path);
    assert.ok(others.includes(lookup.nextName ?? lookup.next), others.join());
    assert.ok(!others.includes(lookup.selected), others.join());
    assert.equal(changed.result.compiled.reuseEvidence.complete, false);
    assert.equal(await reuse([changed.generation], params), undefined);
  });
