import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";

import {
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { manifest, testReuse, testWindow } from "./helpers/ordered_capture.js";
import type { Lookup } from "./helpers/ordered_capture.js";
import { planCapture } from "./helpers/plan_capture.js";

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

const lookups: Lookup[] = [
  {
    name: "a file beside a stylesheet",
    files: { ...packageStyle, "styles/theme/other.style": style },
    selected: "node_modules/theme/variant.style",
    unrelated: [
      "styles/theme/new.style",
      "styles/theme/variant/new.style",
      "styles/theme/variant.js/new.style",
    ],
    earlier: "styles/theme/variant.style",
    resolution: styles,
  },
  {
    name: "a stylesheet folder that is not there",
    files: packageStyle,
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/new.style"],
    earlier: "styles/theme/variant/index.style",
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
    name: "an asset beside a stylesheet",
    files: {
      "entry.mjs": 'import "./styles/main.style";',
      "styles/main.style": 'a { background: url("theme/variant") }',
      "styles/theme/other.data": "",
      "node_modules/theme/variant.data": "",
    },
    selected: "node_modules/theme/variant.data",
    unrelated: ["styles/theme/new.data"],
    earlier: "styles/theme/variant.data",
    resolution: {
      loaders: { ".style": "css", ".data": "dataurl" },
      resolveExtensions: [".js", ".data"],
    },
  },
  {
    name: "style imports of a folder and of the file beside it",
    files: {
      "entry.mjs": 'import "./styles/main.style";',
      "styles/main.style": '@import "theme/variant/"; @import "theme/variant";',
      "styles/theme/variant.style": style,
      "styles/theme/variant/index.style": style,
    },
    selected: "styles/theme/variant/index.style",
    unrelated: [],
    earlier: "styles/theme/variant/index.sheet",
    resolution: {
      loaders: { ".style": "css", ".sheet": "css" },
      resolveExtensions: [".sheet", ".style"],
    },
  },
  {
    name: "a link that reaches nothing beside a stylesheet",
    files: packageStyle,
    links: { "styles/theme/variant.style": "away/variant.style" },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/new.style"],
    earlier: "away/variant.style",
    resolution: styles,
  },
  {
    name: "a folder with the name of a manifest",
    files: {
      ...packageStyle,
      "styles/theme/variant/package.json/other.txt": "",
    },
    selected: "node_modules/theme/variant.style",
    unrelated: ["styles/theme/variant/new.style"],
    earlier: "styles/theme/variant/index.style",
    resolution: styles,
  },
  {
    name: "the module file of a folder with a linked index file",
    files: {
      "entry.mjs": 'import "theme/main.style";',
      "node_modules/theme/package.json": manifest({ name: "theme" }),
      "node_modules/theme/main.style":
        '@import "part/variant"; @import "./shared.style";',
      "node_modules/theme/shared.style": style,
      "node_modules/theme/part/variant/package.json": manifest({
        module: "./file/module",
      }),
      "node_modules/theme/part/variant/file/module.style": style,
    },
    links: {
      "node_modules/theme/part/variant/index.style":
        "node_modules/theme/shared.style",
    },
    selected: "node_modules/theme/part/variant/file/module.style",
    unrelated: [
      "node_modules/theme/part/variant/new.style",
      "node_modules/theme/part/variant/index.sheet",
    ],
    earlier: "node_modules/theme/part/variant/file/module.sheet",
    resolution: {
      loaders: { ".style": "css", ".sheet": "css" },
      resolveExtensions: [".sheet", ".style", ".js"],
    },
  },
];

for (const lookup of lookups) testReuse(lookup);
testWindow(lookups[0]!, "theme/variant");

test("a captured plan names the files in a folder that a written slash names", async (context) => {
  const root = await nativeRoot(context);
  const value = path.join(root, "value");
  await write(
    path.join(root, "entry.mjs"),
    `import ${JSON.stringify(value + path.sep)};`,
  );
  await write(path.join(value, "package.json"), '{"main":"./lib/main"}');
  await write(path.join(value, "index.js"), "");
  const { result } = await bundle(
    nativeParams(root),
    build,
    undefined,
    planCapture(root),
  );
  const { plan } = result;
  assert.ok(plan);
  const names = new Map(
    plan.candidates?.map(([index, names]) => [plan.paths[index], names]),
  );
  assert.ok(names.get(value)?.includes("value.js"));
});
