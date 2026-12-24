import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./helpers/sidecar.js";

interface RelativeCase {
  name: string;
  request: string;
  files: Record<string, string>;
  extensions?: string[];
  selected: string;
}

const label = (value: string) => `export const label: string = "${value}";`;

/** Run a computed require of a workspace package whose build is missing. */
async function computedRequire(
  context: TestContext,
  source: string,
  files: Record<string, string>,
  resolveExtensions: string[] = [],
): Promise<{ result: CssResult; folder: string }> {
  const root = await nativeRoot(context);
  const pkg = path.join(root, "packages/local");
  await write(
    path.join(pkg, "package.json"),
    '{"name":"workspace-local","exports":"./dist/index.js"}',
  );
  await write(path.join(pkg, "src/index.ts"), source);
  for (const [file, text] of Object.entries(files))
    await write(path.join(pkg, "src", file), text);
  await link(pkg, path.join(root, "node_modules/workspace-local"));
  await write(
    path.join(root, "postcss.mjs"),
    `
    const {value} = require(["workspace", "local"].join("-"));
    export default {plugins: [{postcssPlugin:"selected", Once(root) {
      root.append({prop:"selected", value});
    }}]};
  `,
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<CssResult>(
    "processCss",
    cssParams({
      sourceRoot: root,
      postcss: "postcss.mjs",
      moduleResolution: {
        ...bundleParams().moduleResolution,
        packageRoots: [root],
        resolveExtensions,
      },
      text: "a{}",
    }),
  );
  await sidecar.call("shutdown");
  return { result, folder: path.join(pkg, "src") };
}

const cases: RelativeCase[] = [
  {
    name: "an extensionless TypeScript neighbor",
    request: "./label",
    files: { "label.ts": label("source") },
    selected: "source",
  },
  {
    name: "a .js neighbor with a TypeScript source",
    request: "./label.js",
    files: { "label.ts": label("source"), "label.tsx": label("later") },
    selected: "source",
  },
  {
    name: "a .mjs neighbor with a configured extension",
    request: "./label.mjs",
    files: { "label.web.ts": label("web"), "label.ts": label("later") },
    extensions: [".web.ts", ".ts"],
    selected: "web",
  },
  {
    name: "the index file of a folder",
    request: "./label",
    files: { "label/index.ts": label("index") },
    selected: "index",
  },
  {
    name: "the main file of a folder before its index file",
    request: "./label",
    files: {
      "label/package.json": '{"main":"./chosen.js"}',
      "label/chosen.ts": label("main"),
      "label/index.ts": label("index"),
    },
    selected: "main",
  },
  {
    name: "a folder with a final slash and not the file beside it",
    request: "./label/",
    files: { "label.ts": label("file"), "label/index.ts": label("index") },
    selected: "index",
  },
  {
    name: "the file that Node finds before a TypeScript file",
    request: "./label",
    files: { "label.js": 'exports.label = "node";', "label.ts": label("ts") },
    selected: "node",
  },
];

for (const row of cases)
  test(`a computed PostCSS require loads ${row.name}`, async (context) => {
    const { result } = await computedRequire(
      context,
      `import {label} from ${JSON.stringify(row.request)}; export const value = label;`,
      row.files,
      row.extensions,
    );
    assert.equal(/selected:\s*(\w+)/.exec(result.text)?.[1], row.selected);
  });
