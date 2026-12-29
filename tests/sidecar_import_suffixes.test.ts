import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import { bundle, bundleWith } from "../packages/mokly/src/sidecar/bundle.js";
import type { Generation } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import { unmeasured } from "../packages/mokly/src/sidecar/measurements.js";

import { matureMetadata } from "./helpers/mature_metadata.js";
import {
  countedCompile,
  editFingerprint,
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { compile } from "./helpers/sidecar_assets.js";
import { storyMetas, storyUseFixture } from "./helpers/story_use_render.js";

async function project(context: TestContext, files: Record<string, string>) {
  const root = await nativeRoot(context);
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  return { root, params: nativeParams(root) };
}

const graph = ({ modules }: BundleResult) =>
  modules.map(({ path, imports }) => [path, imports]);

const inputs = (root: string, { compiled }: Generation) =>
  Object.keys(compiled.inputs)
    .filter((file) => /\.m?js$/.test(file))
    .map((file) => path.relative(root, file).replaceAll(path.sep, "/"))
    .sort();

/** Each value is an object of its own module instance. */
const value =
  'export { default as inner } from "./inner.mjs"; export default {};';
const moduleValue = /value_default\d* = \{\}/g;
const instances = {
  "value.mjs": value,
  "inner.mjs": "export default 1;",
  "node_modules/pkg/package.json": '{"name":"pkg"}',
  "node_modules/pkg/value.mjs": "export default {};",
};

test("suffixed imports of one file stay separate modules and name the file", async (context) => {
  const { root } = await project(context, instances);
  const { result, value } = await compile(
    root,
    ["./value.mjs", "./value.mjs?a", "./value.mjs?b/c", "./value.mjs#d"]
      .concat("./value.mjs?a", "pkg/value.mjs?a")
      .map((name, index) => `import v${index} from "${name}";`)
      .join("\n"),
    "[v0, v1, v2, v3, v4, v5]",
  );
  assert.ok(Array.isArray(value));
  assert.equal(value[1], value[4]);
  assert.equal(new Set(value).size, 5);
  const file = "value.mjs";
  assert.deepEqual(graph(result), [
    ["entry.mjs", [file, file, file, file, file, "node_modules/pkg/value.mjs"]],
    ["inner.mjs", []],
    ["node_modules/pkg/value.mjs", []],
    ["value.mjs", ["inner.mjs"]],
  ]);
});

test("a file name with a suffix character keeps its name beside a suffixed import", async (context) => {
  const { root } = await project(context, {
    "value.mjs": 'export default "suffix";',
    "value.mjs#own.mjs": 'export default "own";',
  });
  const { result, value } = await compile(
    root,
    'import own from "./value.mjs#own.mjs"; import suffixed from "./value.mjs#other";',
    "[own, suffixed]",
  );
  assert.deepEqual(value, ["own", "suffix"]);
  assert.deepEqual(graph(result), [
    ["entry.mjs", ["value.mjs#own.mjs", "value.mjs"]],
    ["value.mjs", []],
    ["value.mjs#own.mjs", []],
  ]);
});

test("imports of one file with other attributes name the file", async (context) => {
  const { root } = await project(context, { "value.json": "[1]" });
  const { result, value } = await compile(
    root,
    'import json from "./value.json"; import text from "./value.json" with {type:"text"};',
    "[json, text]",
  );
  assert.deepEqual(value, [[1], "[1]"]);
  assert.deepEqual(graph(result), [
    ["entry.mjs", ["value.json", "value.json"]],
    ["value.json", []],
  ]);
});

test("a template import with other attributes names each matched file", async (context) => {
  const { root } = await project(context, {
    "data/a.json": "[1]",
    "data/b.json": "[2]",
  });
  const { result, value } = await compile(
    root,
    `import json from "./data/a.json";
const text = async (name) =>
  (await import(\`./data/\${name}.json\`, {with:{type:"text"}})).default;`,
    'Promise.all([json, text("a"), text("b")])',
  );
  assert.deepEqual(await value, [[1], "[1]", "[2]"]);
  assert.deepEqual(graph(result), [
    ["data/a.json", []],
    ["data/b.json", []],
    ["entry.mjs", ["data/a.json", "data/a.json", "data/b.json"]],
  ]);
});

test("a suffixed import of a linked package reports its unmapped folder", async (context) => {
  const { root } = await project(context, {
    "app/entry.mjs": 'export { default } from "pkg?a";',
    "store/pkg/package.json": '{"name":"pkg","main":"value.mjs"}',
    "store/pkg/value.mjs": "export default 1;",
  });
  await link(
    path.join(root, "store/pkg"),
    path.join(root, "app/node_modules/pkg"),
  );
  const { result } = await bundle(
    nativeParams(root, { entryFiles: ["app/entry.mjs"] }),
    build,
  );
  assert.deepEqual(result.unmappedDependencyDirectories, ["app/node_modules"]);
});

for (const [name, added] of [
  ["a file of the whole name", "folder#part/index.js"],
  ["an earlier entry file of the folder", "folder/lib/main.js"],
])
  test(`${name} ends the reuse of a suffixed import`, async (context) => {
    matureMetadata(context);
    const { root, params } = await project(context, {
      "entry.mjs": 'export { default } from "./folder#part";',
      "folder/package.json": '{"main":"./lib/main"}',
      "folder/index.js": 'export default "index";',
    });
    const { generation, result } = await bundle(params, build);
    assert.equal(result.compiled.reuseEvidence.complete, true);
    assert.deepEqual(inputs(root, generation), [
      "entry.mjs",
      "folder/index.js",
    ]);
    assert.equal((await reuse([generation], params))?.id, generation.id);
    await write(path.join(root, added!), 'export default "added";');
    assert.equal((await reuse([generation], params))?.id, undefined);
    const next = await bundle(params, build);
    assert.deepEqual(inputs(root, next.generation), ["entry.mjs", added]);
  });

test("a Serve edit with a plan keeps the modules of suffixed imports", async (context) => {
  matureMetadata(context);
  const { params } = await project(context, {
    ...instances,
    "node_modules/pkg/package.json": '{"name":"pkg","type":"module"}',
    "node_modules/pkg/value.mjs":
      'export { default as only } from "./inner.js?a";',
    "node_modules/pkg/inner.js": "export default 1;",
    "entry.mjs": `export { default as a } from "./value.mjs?a";
export { default as b } from "./value.mjs"; export { only } from "pkg/value.mjs";`,
  });
  const native = await bundleWith(params, build, unmeasured, {
    mode: "native",
  });
  assert.ok(!("generation" in native) && native.plan);
  const counted = countedCompile();
  const edit = (compile: typeof build, plan?: BundleResult["plan"]) =>
    bundle(params, compile, undefined, undefined, "serveEdit", plan);
  const planned = editFingerprint(
    (await edit(counted.compile, native.plan)).result,
  );
  assert.equal(counted.counts.compilations, 1);
  assert.deepEqual(planned, editFingerprint((await edit(build)).result));
  assert.equal(planned.compiled.code.match(moduleValue)?.length, 2);
});

for (const [name, version, file] of [
  ["the base source", undefined, "source/value.ts"],
  ["the base source of a changed package", 1, "source/value.ts"],
  ["the base build of a changed package", 1, "esm/value.js"],
] as const)
  test(`suffixed imports of a workspace package select ${name}`, async (context) => {
    const manifest = { name: "ui", exports: "./esm/value.js" };
    const { root } = await project(context, {
      "head/packages/ui/package.json": JSON.stringify(manifest),
      "head/packages/ui/release/value.js": "export default 1;",
      "base/packages/ui/package.json": JSON.stringify({ ...manifest, version }),
      [`base/packages/ui/${file}`]: "export default {};",
      "base/entry.mjs": `export { default as a } from "ui?a"; export { default as b } from "ui?b";`,
    });
    const [head, base] = [path.join(root, "head"), path.join(root, "base")];
    const pkg = path.join(head, "packages/ui");
    await link(path.join(pkg, "release"), path.join(pkg, "esm"));
    await link(pkg, path.join(head, "node_modules/ui"));
    const { result } = await bundle(
      nativeParams(
        base,
        { repositoryRoots: [head] },
        { packageRoots: [head], sourcePackages: [{ ui: { esm: "source" } }] },
      ),
      build,
    );
    assert.deepEqual(graph(result), [
      ["entry.mjs", [`packages/ui/${file}`, `packages/ui/${file}`]],
      [`packages/ui/${file}`, []],
    ]);
    assert.equal(result.compiled.code.match(moduleValue)?.length, 2);
  });

const badge = `import React from "react";
import { defineComponent } from "@mokly/mokly";
export const badge = defineComponent({ title: "Badge", path: "badge", description: "",
  propSchema: { type: "object", properties: {}, additionalProperties: false },
  render: () => <i /> });
`;
const child = `import React from "react";
import { badge } from "./badge.mockup.js";
export const Child = () => <><badge.Component /><badge.Component {...{}} key="spread" /></>;
`;

for (const vite of [false, true])
  test(`${vite ? "Vite" : "esbuild"} gives a call site in a suffixed module its file`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "app/card.tsx": "export const Card = () => <b />;",
      ...storyMetas("./app/card.js", ["Card"]),
      "app/badge.mockup.tsx": badge,
      "app/child.tsx": child,
      "screen.mockup.tsx": `import React from "react";
import { defineScreen } from "@mokly/mokly";
import { Child } from "./app/child.js?preview#a/b";
export default defineScreen({ title: "Suffix", description: "", render: () => <Child /> });
`,
    });
    for (const stories of [false, true]) {
      const compiled = await fixture.compile(vite, stories);
      const { instances } = await compiled.screen();
      assert.deepEqual(
        instances.map(({ id, source }) => ({ id, source })),
        [
          {
            id: "badge",
            source: { path: "app/child.tsx", line: 3, column: 30 },
          },
          {
            id: "badge-spread",
            source: { path: "app/child.tsx", line: 3, column: 49 },
          },
        ],
      );
    }
  });

test("an esbuild error in a suffixed module gives its file and authored column", async (context) => {
  const { root } = await project(context, {
    "value.jsx": `const Tag = "b"; const tag = <Tag {...{}} key="a" />; const let = 1;`,
  });
  await assert.rejects(compile(root, 'import "./value.jsx?a";', "1"), {
    code: "bundle-failed",
    message: /^value\.jsx:1:61: /,
  });
});
