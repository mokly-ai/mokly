import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  nativeParams,
  nativeRoot,
  packageAt,
  write,
} from "./helpers/native_resolution.js";
import { compile } from "./helpers/sidecar_assets.js";
import { afterEvidence, capture } from "./helpers/sidecar_capture.js";

test("a suffixed import of a linked file whose name holds a suffix names that file", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "value.mjs"), 'export default "short";');
  const long = path.join(root, "value.mjs#own.mjs");
  await write(long, 'export default "long";');
  await link(long, path.join(root, "name.mjs"), "file");
  const { result, value } = await compile(
    root,
    'import long from "./name.mjs?a"; import short from "./value.mjs?a";',
    "[long, short]",
  );
  assert.deepEqual(value, ["long", "short"]);
  assert.deepEqual(result.modules[0]?.imports, [
    "value.mjs#own.mjs",
    "value.mjs",
  ]);
});

test("a base import with a suffix selects the nearest installed package", async (context) => {
  const root = await nativeRoot(context);
  const [head, base] = [path.join(root, "head"), path.join(root, "base")];
  for (const folder of ["node_modules/pkg", "app/node_modules/pkg"])
    await packageAt(path.join(head, folder), "pkg", "export default 1;");
  await write(
    path.join(base, "app/entry.mjs"),
    'import "pkg"; import "pkg?a";',
  );
  const { result } = await bundle(
    nativeParams(
      base,
      { entryFiles: ["app/entry.mjs"] },
      { dependencyRoot: head, packageRoots: [head] },
    ),
    build,
  );
  const nearest = "app/node_modules/pkg/index.mjs";
  assert.deepEqual(result.modules[0]?.imports, [nearest, nearest]);
});

test("a suffixed import of a workspace package without a build selects its source", async (context) => {
  const root = await nativeRoot(context);
  const ui = path.join(root, "packages/ui");
  await write(
    path.join(ui, "package.json"),
    '{"name":"ui","exports":"./dist/value.js"}',
  );
  await write(path.join(ui, "src/value.ts"), "export default {};");
  await link(ui, path.join(root, "node_modules/ui"));
  const { result, value } = await compile(
    root,
    'import a from "ui"; import b from "ui?b";',
    "a === b",
  );
  assert.equal(value, false);
  const source = "packages/ui/src/value.ts";
  assert.deepEqual(result.modules[0]?.imports, [source, source]);
});

test("a Serve edit with a suffixed import is not used again", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "folder/index.js"), "export default 1;");
  for (const [specifier, marked] of [
    ["./folder", "serveEdit"],
    ["./folder#part", undefined],
  ]) {
    await write(path.join(root, "entry.mjs"), `import "${specifier}";`);
    const params = nativeParams(root);
    const { generation, result } = await bundle(
      params,
      build,
      undefined,
      undefined,
      "serveEdit",
    );
    assert.equal(result.compiled.reuseEvidence.uncaptured, marked);
    const again = await reuse([generation], params, "serveEdit");
    assert.equal(again?.id, marked && generation.id);
  }
});

test("a file of the whole name that is away during the compile ends the reuse", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "entry.mjs"), 'import "./value#own";');
  await write(path.join(root, "value.js"), "export default 1;");
  const whole = path.join(root, "value#own.js");
  const held = path.join(root, "held.js");
  await write(whole, "export default 2;");
  let away = false;
  const { result } = await bundle(
    nativeParams(root),
    (async (options) => {
      afterEvidence(options, async ({ path: name }) => {
        if (name !== "./value#own" || away) return;
        away = true;
        await fs.rename(whole, held);
      });
      const result = await build(options);
      if (away) await fs.rename(held, whole);
      away = false;
      return result;
    }) as typeof build,
    undefined,
    capture(),
  );
  assert.deepEqual(result.modules[0]?.imports, ["value.js"]);
  assert.equal(result.compiled.reuseEvidence.complete, false);
});

test("a suffixed import of React shares the runtime of the renderer", async (context) => {
  const root = await nativeRoot(context);
  await link(
    path.resolve("node_modules/react"),
    path.join(root, "node_modules/react"),
  );
  const { result, value } = await compile(
    root,
    'import * as react from "react"; import * as suffixed from "react?a";',
    "react.useState === suffixed.useState",
  );
  assert.equal(value, true);
  assert.deepEqual(
    result.modules.map((module) => module.path),
    ["entry.mjs"],
  );
});

test("an import of a linked file whose name holds a suffix reports its unmapped folder", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "app/entry.mjs"), 'import "name#own.mjs";');
  await write(path.join(root, "store/value.mjs"), "export default 1;");
  await link(
    path.join(root, "store/value.mjs"),
    path.join(root, "app/node_modules/name#own.mjs"),
    "file",
  );
  const { result } = await bundle(
    nativeParams(root, { entryFiles: ["app/entry.mjs"] }),
    build,
  );
  assert.deepEqual(result.unmappedDependencyDirectories, ["app/node_modules"]);
});
