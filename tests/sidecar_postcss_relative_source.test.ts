import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";
import type { ProcessCssParams } from "../packages/mokly/src/generated/sidecar/ProcessCssParams.js";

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

/** Run a PostCSS module that puts `value` in the CSS. */
async function moduleValue(
  context: TestContext,
  root: string,
  body: string,
  params: Partial<ProcessCssParams> = {},
): Promise<CssResult> {
  await write(
    path.join(root, "postcss.mjs"),
    `${body}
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
      },
      text: "a{}",
      ...params,
    }),
  );
  await sidecar.call("shutdown");
  return result;
}

const selected = (result: CssResult) =>
  /selected:\s*(\w+)/.exec(result.text)?.[1];

/** Run a computed require of a workspace package whose build is missing. */
async function computedRequire(
  context: TestContext,
  { request, files, extensions = [] }: RelativeCase,
): Promise<CssResult> {
  const root = await nativeRoot(context);
  const pkg = path.join(root, "packages/local");
  await write(
    path.join(pkg, "package.json"),
    '{"name":"workspace-local","exports":"./dist/index.js"}',
  );
  await write(
    path.join(pkg, "src/index.ts"),
    `import {label} from ${JSON.stringify(request)}; export const value = label;`,
  );
  for (const [file, text] of Object.entries(files))
    await write(path.join(pkg, "src", file), text);
  await link(pkg, path.join(root, "node_modules/workspace-local"));
  return moduleValue(
    context,
    root,
    'const {value} = require(["workspace", "local"].join("-"));',
    {
      moduleResolution: {
        ...bundleParams().moduleResolution,
        packageRoots: [root],
        resolveExtensions: extensions,
      },
    },
  );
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
    assert.equal(selected(await computedRequire(context, row)), row.selected);
  });

test("a computed PostCSS require of another missing file keeps Node's error", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "label.json.ts"), label("script"));
  await write(path.join(root, "theme.js"), 'exports.label = "script";');
  await write(path.join(root, "source.ts"), label("script"));
  const alias = path.join(await nativeRoot(context), "alias");
  await link(root, alias);
  const result = await moduleValue(
    context,
    root,
    `const load = (name) => {
      try { return require(name).label; } catch (error) { return error.code; }
    };
    const value = ["./label.json", "./theme.mjs", ${JSON.stringify(path.join(alias, "source"))}].map(load).join("_");`,
  );
  assert.equal(selected(result), Array(3).fill("MODULE_NOT_FOUND").join("_"));
});

test("a module of a computed PostCSS require imports its own files and packages", async (context) => {
  const root = await nativeRoot(context);
  for (const [file, source] of Object.entries({
    "lib/plugin.cjs": `module.exports = async () => [
      await import("./module.mjs"),
      await import("./common.cjs"),
      await import("./errors.js"),
      await import("./typed.ts", {}),
      await import("installed"),
      await import("./absent.mjs").catch((error) => ({ label: error.code })),
      await import("./broken.mjs").catch((error) => ({ label: error.code })),
    ].map(({ label }) => label).join("_");`,
    "lib/module.mjs": 'export const label = "module";',
    "lib/common.cjs": 'exports.label = "common";',
    "lib/errors.js": 'exports.label = "errors";',
    "lib/typed.ts": label("typed"),
    "lib/broken.mjs": 'import "absent-package";',
    "node_modules/installed/package.json":
      '{ "name": "installed", "type": "module", "exports": { "import": "./index.js" } }',
    "node_modules/installed/index.js": 'export const label = "installed";',
  }))
    await write(path.join(root, file), source);

  const result = await moduleValue(
    context,
    root,
    'const name = "./lib/plugin.cjs"; const value = await require(name)();',
  );

  assert.equal(
    selected(result),
    "module_common_errors_typed_installed_ERR_MODULE_NOT_FOUND_ERR_MODULE_NOT_FOUND",
  );
});

test("a computed PostCSS require finds a source beside a linked installed folder", async (context) => {
  const root = await nativeRoot(context);
  const installed = path.join(root, "node_modules/installed");
  await write(path.join(installed, "index.ts"), label("installed"));
  await write(path.join(root, "label.ts"), label("beside"));
  await link(installed, path.join(root, "label"));
  const result = await moduleValue(
    context,
    root,
    'const value = require(["./", "label"].join("")).label;',
  );
  assert.equal(selected(result), "beside");
});

test("a computed PostCSS resolve records its source and the earlier candidates of each folder", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "one/label.ts"), label("one"));
  await write(path.join(root, "two/label.ts"), label("two"));
  const result = await moduleValue(
    context,
    root,
    `import path from "node:path";
    const paths = ["one", "two"].map((name) => path.join(import.meta.dirname, name));
    const value = path.basename(path.dirname(require.resolve("./label", {paths})));`,
  );
  assert.equal(selected(result), "one");
  const evidence = result.readEvidence;
  assert.ok(evidence.modules.includes(path.join(root, "one/label.ts")));
  const absent = new Set(evidence.absent);
  for (const [file, recorded] of [
    ["one/label.tsx", true],
    ["two/label.js", true],
    ["two/label.tsx", false],
  ] as const)
    assert.equal(absent.has(path.join(root, file)), recorded, file);
});

test("a computed PostCSS require follows a workspace link in a relative path", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "packages/local/label.ts"), label("linked"));
  await link(
    path.join(root, "packages/local"),
    path.join(root, "node_modules/local"),
  );
  const result = await moduleValue(
    context,
    root,
    'const value = require(["./node_modules", "local", "label"].join("/")).label;',
  );
  assert.equal(selected(result), "linked");
});

test("a base PostCSS require finds the neighbor of its own source", async (context) => {
  const root = await nativeRoot(context);
  const head = path.join(root, "head");
  const base = path.join(root, "base");
  for (const side of [head, base])
    await write(
      path.join(side, "packages/local/package.json"),
      '{"name":"workspace-local","exports":"./dist/index.js"}',
    );
  await write(
    path.join(head, "packages/local/dist/index.js"),
    'exports.value = "head-build";',
  );
  await write(
    path.join(head, "packages/local/src/label.js"),
    'exports.label = "head";',
  );
  await write(
    path.join(base, "packages/local/src/index.ts"),
    'export {label as value} from "./label.js";',
  );
  await write(path.join(base, "packages/local/src/label.ts"), label("base"));
  await link(
    path.join(head, "packages/local"),
    path.join(head, "node_modules/workspace-local"),
  );
  const result = await moduleValue(
    context,
    base,
    'const {value} = require(["workspace", "local"].join("-"));',
    {
      repositoryRoots: [head],
      moduleResolution: {
        ...bundleParams().moduleResolution,
        dependencyRoot: head,
        packageRoots: [head],
      },
    },
  );
  assert.equal(selected(result), "base");
  const absent = result.readEvidence.absent ?? [];
  assert.ok(absent.includes(path.join(base, "packages/local/src/label.js")));
  assert.ok(absent.every((file) => file.startsWith(base + path.sep)));
});
