import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { afterEvidence } from "./helpers/sidecar_capture.js";

interface Lookup {
  name: string;
  /** The project, with an entry and without the `earlier` file. */
  files: Record<string, string>;
  selected: string;
  /** Files that esbuild does not look for before `selected`. */
  unrelated: string[];
  /** The file that esbuild selects when it is present. */
  earlier: string;
  links?: Record<string, string>;
  resolution?: Partial<BundleParams["moduleResolution"]>;
}

const manifest = (value: object) => JSON.stringify(value);
const style = "a { color: red }";
const styles = {
  loaders: { ".style": "css" },
  resolveExtensions: [".style", ".js"],
} satisfies Partial<BundleParams["moduleResolution"]>;

/** A package style, and a stylesheet that imports it by a bare name. */
const packageStyle = {
  "entry.mjs": 'import "./styles/main.style";',
  "styles/main.style": '@import "theme/variant";',
  "node_modules/theme/package.json": manifest({ name: "theme" }),
  "node_modules/theme/variant.style": style,
};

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
    name: "a file beside a stylesheet",
    files: { ...packageStyle, "styles/theme/other.style": style },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/new.style"],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
  {
    name: "a stylesheet folder that is not there",
    files: packageStyle,
    selected: "node_modules/theme/variant.style",
    unrelated: [],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
  {
    name: "the index of a folder beside a stylesheet",
    files: { ...packageStyle, "styles/theme/variant/other.style": style },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/new.style", "styles/theme/new.style"],
    earlier: "styles/theme/variant/index.style",
    resolution: styles,
  },
  {
    name: "the main file of a folder beside a stylesheet",
    files: {
      ...packageStyle,
      "styles/theme/variant/package.json": manifest({ main: "./lib/main" }),
      "styles/theme/variant/lib/other.style": style,
    },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/lib/new.style"],
    earlier: "styles/theme/variant/lib/main.style",
    resolution: styles,
  },
  {
    name: "a file beside the stylesheet of an earlier JavaScript import",
    files: {
      ...packageStyle,
      "entry.mjs": 'import "./styles/main.js";',
      "styles/main.js": 'import "theme/variant"; import "./main.style";',
      "styles/theme/other.style": style,
    },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/new.style"],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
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
];

async function project(root: string, lookup: Lookup): Promise<BundleParams> {
  for (const [file, text] of Object.entries(lookup.files))
    await write(path.join(root, file), text);
  for (const [file, target] of Object.entries(lookup.links ?? {}))
    await link(path.join(root, target), path.join(root, file));
  return nativeParams(root, {}, lookup.resolution);
}

for (const lookup of lookups)
  test(`reuse ends only for a file earlier in the lookup: ${lookup.name}`, async (context) => {
    const root = await nativeRoot(context);
    const params = await project(root, lookup);
    const { generation, result } = await bundle(params, build);
    assert.equal(result.compiled.reuseEvidence.complete, true);
    assert.ok(moduleNames(result).includes(lookup.selected));
    const reused = async () => (await reuse([generation], params))?.id;
    assert.equal(await reused(), generation.id);

    for (const file of lookup.unrelated) await write(path.join(root, file), "");
    assert.equal(await reused(), generation.id);

    await write(path.join(root, lookup.earlier), "");
    assert.equal(await reused(), undefined);
    const fresh = moduleNames((await bundle(params, build)).result);
    assert.ok(fresh.includes(lookup.earlier), fresh.join());
  });

for (const [name, specifier] of [
  ["a file beside a stylesheet", "theme/variant"],
  ["the main file of a relative folder", "./value"],
])
  test(`reuse ends when the compile did not see ${name}`, async (context) => {
    const root = await nativeRoot(context);
    const lookup = lookups.find((lookup) => lookup.name === name)!;
    const params = await project(root, lookup);
    const earlier = path.join(root, lookup.earlier);
    await write(earlier, "");
    const compile: typeof build = (options) => {
      afterEvidence(options, async (args) => {
        if (args.path === specifier) await fs.rm(earlier, { force: true });
      });
      return build(options);
    };
    const { generation, result } = await bundle(params, compile);
    assert.ok(moduleNames(result).includes(lookup.selected));
    assert.equal(result.compiled.reuseEvidence.complete, false);
    await write(earlier, "");
    assert.equal(await reuse([generation], params), undefined);
  });
