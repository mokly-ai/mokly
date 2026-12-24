import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import { write } from "./helpers/native_resolution.js";
import { folderPackage } from "./helpers/package_folder.js";
import type { FolderCase } from "./helpers/package_folder.js";

interface OrderCase extends FolderCase {
  entry?: string;
  extensions?: string[];
  prepare?: (root: string) => Promise<void>;
}

const orders: OrderCase[] = [
  {
    name: "an installed JavaScript file beside a TypeScript file",
    route: "installed",
    original: "lib/value.js",
    extra: ["lib/value.ts"],
  },
  {
    name: "a source TypeScript file beside a JavaScript file",
    original: "lib/value.ts",
    extra: ["lib/value.js"],
  },
  {
    name: "a configured extension order",
    original: "lib/value.js",
    extra: ["lib/value.ts"],
    extensions: [".js", ".ts"],
  },
  {
    name: "a module field beside index files",
    original: "lib/value/chosen.js",
    extra: ["lib/value/index.js"],
    nestedManifest: '{"module":"./chosen.js"}',
  },
  {
    name: "a required index file beside a module field",
    extra: ["lib/value/other.js"],
    nestedManifest: '{"module":"./other.js"}',
    entry: 'export const value = require("chosen/sub/value").value;',
  },
  {
    name: "a configured main field beside main",
    original: "lib/value/chosen.js",
    extra: ["lib/value/other.js"],
    nestedManifest: '{"main":"./other.js","style":"./chosen.js"}',
    mainFields: ["style", "main"],
  },
  {
    name: "a file beside a main folder with a final slash",
    original: "lib/value/dist.ts",
    extra: ["lib/value/index.js"],
    nestedManifest: '{"main":"./dist/"}',
  },
  // A backslash is part of the name except on Windows.
  ...(process.platform === "win32"
    ? []
    : [
        {
          name: "a main folder with a final backslash",
          original: "lib/value/dist\\/index.js",
          nestedManifest: '{"main":"./dist\\\\"}',
        },
      ]),
  {
    name: "an exact target of a bare remap",
    manifest: '{"name":"chosen","imports":{"#sub/":"other/sub/"}}',
    request: "#sub/value",
    original: "node_modules/other/lib/value.ts",
    extra: ["node_modules/other/lib/value.js.ts"],
    prepare: (root) =>
      write(
        path.join(root, "node_modules/other/package.json"),
        '{"name":"other","exports":{"./sub/value":"./lib/value.js"}}',
      ),
  },
  {
    name: "a name that esbuild does not fold",
    request: "chosen/sub/\u1c8a",
    original: "lib/\u1c8a/index.js",
    extra: ["lib/\u1c89.ts"],
  },
  {
    name: "a workspace source of a built main target",
    original: "lib/value/src/index.ts",
    extra: ["lib/value/dist/index.js"],
    nestedManifest: '{"name":"inner","main":"./dist/index.js"}',
  },
];

for (const row of orders)
  test(`marked folder reuse survives ${row.name}`, async (context) => {
    const fixture = await folderPackage(context, row);
    if (row.entry) await write(path.join(fixture.root, "entry.mjs"), row.entry);
    await row.prepare?.(fixture.root);
    fixture.params.moduleResolution.resolveExtensions = row.extensions ?? [];
    const first = await bundle(
      fixture.params,
      build,
      undefined,
      undefined,
      "serveEdit",
    );
    assert.match(first.result.compiled.code, /original-index/);
    assert.doesNotMatch(first.result.compiled.code, /unused-index/);
    assert.equal(
      (await reuse([first.generation], fixture.params, "serveEdit"))
        ?.runtimeKey,
      first.result.compiled.runtimeKey,
    );
  });

test("marked folder reuse survives a source edit of an inactive workspace target", async (context) => {
  const fixture = await folderPackage(context, {
    name: "inactive workspace target",
    manifest:
      '{"name":"chosen","exports":{"./sub/":{"import":"./lib/","require":"./other/"}}}',
    extra: ["other/value/dist/index.js", "other/value/src/index.ts"],
  });
  await write(
    path.join(fixture.pkg, "other/value/package.json"),
    '{"name":"inner","main":"./dist/index.js"}',
  );
  const first = await bundle(
    fixture.params,
    build,
    undefined,
    undefined,
    "serveEdit",
  );
  await write(
    path.join(fixture.pkg, "other/value/src/index.tsx"),
    "export {};",
  );
  assert.equal(
    (await reuse([first.generation], fixture.params, "serveEdit"))?.runtimeKey,
    first.result.compiled.runtimeKey,
  );
});
