import assert from "node:assert/strict";
import fsSync from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import { definitionData } from "../packages/mokly/src/authoring/runtime.js";
import { bundle, bundleWith } from "../packages/mokly/src/sidecar/bundle.js";
import { describe } from "../packages/mokly/src/sidecar/describe.js";
import { unmeasured } from "../packages/mokly/src/sidecar/measurements.js";

import {
  countedCompile,
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const text = (value: string) => `export default "${value}";`;

const entry = `import { definePage } from "@mokly/mokly";
import { load } from "pkg";
export default definePage({ title: "Locale", description: "", render: load });`;

/** A head whose installed package has a template import, and an extracted base. */
async function sides(
  context: TestContext,
  source: string,
  files: { head: Record<string, string>; base: Record<string, string> },
) {
  const root = await nativeRoot(context);
  const [head, base] = [path.join(root, "head"), path.join(root, "base")];
  for (const [side, texts] of [
    [head, files.head],
    [base, files.base],
  ] as const)
    for (const [file, value] of Object.entries(texts))
      await write(path.join(side, file), value);
  await write(path.join(base, "entry.mjs"), entry);
  const pkg = path.join(head, "node_modules/pkg");
  await write(path.join(pkg, "package.json"), '{"name":"pkg","main":"i.mjs"}');
  await write(path.join(pkg, "i.mjs"), source);
  const params = nativeParams(
    base,
    { repositoryRoots: [head] },
    { dependencyRoot: head, packageRoots: [head] },
  );
  return { head, base, params };
}

async function compile(params: ReturnType<typeof nativeParams>) {
  const { generation, result } = await bundle(params, build);
  generation.maps = {};
  await describe(generation);
  const data = definitionData(generation.handles.get("entry.mjs#default"));
  const render = data?.input.render;
  assert.ok(typeof render === "function");
  return { result, value: await render() };
}

test("a base template import reads the tracked copy of each file that it finds", async (context) => {
  const { head, base, params } = await sides(
    context,
    `import fixed from "./locale/en.mjs";
export const load = () => Promise.all(["en", "fr"].map(async (name) =>
  (await import(\`./locale/\${name}.mjs\`)).default)).then((all) => [fixed, ...all]);`,
    {
      head: {
        "node_modules/pkg/locale/en.mjs": text("head"),
        "node_modules/pkg/locale/fr.mjs": text("installed"),
      },
      base: {
        "node_modules/pkg/locale/en.mjs":
          'export { default } from "./own.mjs";',
        "node_modules/pkg/locale/own.mjs": text("base"),
        "node_modules/pkg/locale/de.mjs": text("base only"),
      },
    },
  );
  const { result, value } = await compile(params);
  assert.deepEqual(value, ["base", "base", "installed"]);
  const locale = "node_modules/pkg/locale";
  assert.deepEqual(
    result.modules.map(({ path, imports }) => [path, imports]),
    [
      ["entry.mjs", ["node_modules/pkg/i.mjs"]],
      [
        "node_modules/pkg/i.mjs",
        [`${locale}/en.mjs`, `${locale}/en.mjs`, `${locale}/fr.mjs`],
      ],
      [`${locale}/en.mjs`, [`${locale}/own.mjs`]],
      [`${locale}/fr.mjs`, []],
      [`${locale}/own.mjs`, []],
    ],
  );
  const inputs = Object.keys(result.compiled.inputs);
  assert.ok(inputs.includes(path.join(base, locale, "en.mjs")));
  assert.ok(!inputs.includes(path.join(head, locale, "en.mjs")));
});

const load = `const name = "en";
export const load = () => import(\`./locale/\${name}.mjs\`).then((all) => all.default);`;

test("a base template import names a file whose tracked copy is a link", async (context) => {
  const kit = "node_modules/pkg/kit";
  const { head, base, params } = await sides(
    context,
    `export const load = () => Promise.all(["a", "z"].map(async (name) =>
  (await import(\`./kit/\${name}.mjs\`)).default));`,
    {
      head: { [`${kit}/a.mjs`]: text("head") },
      base: { [`${kit}/a.mjs`]: text("base") },
    },
  );
  await link(
    path.join(base, kit, "a.mjs"),
    path.join(base, kit, "z.mjs"),
    "file",
  );
  const names = async () => {
    const { result } = await bundle(params, build);
    return result.modules.find(({ path }) => path.endsWith("i.mjs"))!
      .linkedNames;
  };
  assert.equal(await names(), undefined);
  await write(path.join(head, kit, "z.mjs"), text("installed"));
  assert.deepEqual(await names(), [["./kit/z.mjs", `${kit}/a.mjs`]]);
  const other = "node_modules/pkg/other/z.mjs";
  await write(path.join(base, other), text("other"));
  await fs.rm(path.join(base, kit, "z.mjs"));
  await link(path.join(base, other), path.join(base, kit, "z.mjs"), "file");
  assert.deepEqual(await names(), [["./kit/z.mjs", other]]);
});

test("a base template import through a workspace link reads the base source", async (context) => {
  const { head, params } = await sides(context, load, {
    head: { "packages/locale/en.mjs": text("head") },
    base: { "packages/locale/en.mjs": text("base") },
  });
  await link(
    path.join(head, "packages/locale"),
    path.join(head, "node_modules/pkg/locale"),
  );
  const { result, value } = await compile(params);
  assert.equal(value, "base");
  assert.ok(
    result.modules.some(({ path }) => path === "packages/locale/en.mjs"),
  );
});

test("a base template import of untracked files takes one compile", async (context) => {
  const { params } = await sides(context, load, {
    head: { "node_modules/pkg/locale/en.mjs": text("installed") },
    base: {},
  });
  const { compile, counts } = countedCompile();
  await bundle(params, compile);
  assert.equal(counts.compilations, 1);
});

test("a base looks for no copy of a file that an import resolves", async (context) => {
  const { base, params } = await sides(
    context,
    'export { load } from "typed";',
    {
      head: {
        "node_modules/typed/package.json":
          '{"name":"typed","main":"index.js","type":"module"}',
        "node_modules/typed/index.js":
          'export { default as load } from "./load.js";',
        "node_modules/typed/load.js": "export default () => 'installed';",
      },
      base: {},
    },
  );
  const { compile, counts } = countedCompile();
  const real = context.mock.method(fsSync.realpathSync, "native");
  await bundle(params, compile);
  assert.equal(counts.compilations, 2);
  const copies = path.join(base, "node_modules");
  assert.deepEqual(
    real.mock.calls
      .map(({ arguments: [file] }) => String(file))
      .filter((file) => file.startsWith(copies) && path.extname(file)),
    [],
  );
});

test("a workspace build that only the head has keeps the plan of a base", async (context) => {
  const { head, params } = await sides(
    context,
    'export { default as load } from "ui";',
    {
      head: {
        "packages/ui/package.json": '{"name":"ui","main":"dist/index.js"}',
        "packages/ui/dist/index.js":
          "const name = 'en'; export default () => import(`./locale/${name}.js`);",
        "packages/ui/dist/locale/en.js": text("head"),
      },
      base: {
        "packages/ui/package.json": '{"name":"ui","main":"dist/index.js"}',
        "packages/ui/src/index.ts": "export default () => 'base';",
      },
    },
  );
  await link(
    path.join(head, "packages/ui"),
    path.join(head, "node_modules/ui"),
  );
  const native = await bundleWith(params, build, unmeasured, {
    mode: "native",
  });
  assert.ok(!("generation" in native) && native.plan);
  assert.equal((await compile(params)).value, "base");
});

test("a base template import rejects a tracked copy outside the base", async (context) => {
  const file = "node_modules/pkg/locale/en.mjs";
  const { base, params } = await sides(context, load, {
    head: { [file]: text("head") },
    base: {},
  });
  const outside = path.join(base, "../outside.mjs");
  await fs.writeFile(outside, text("outside"));
  await link(outside, path.join(base, file), "file");
  await assert.rejects(bundle(params, build), {
    code: "bundle-failed",
    message: /: dependency source escapes this side's sourceRoot$/,
  });
});
