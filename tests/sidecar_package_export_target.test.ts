import assert from "node:assert/strict";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";
import type { BuildOptions, ImportKind } from "esbuild";

import {
  bundleSelection,
  nodeSelection,
  packageExportTarget,
} from "../packages/mokly/src/sidecar/package-export-target.js";
import { parsePackageJson } from "../packages/mokly/src/sidecar/package-json.js";

import { nativeRoot, write } from "./helpers/native_resolution.js";

const conditionMap = `{
  "types": "./types.js", "custom": "./custom.js", "browser": "./browser.js",
  "module": "./module.js", "require": "./require.js", "import": "./import.js"
}`;

/** The exports of each package, its import subpath, and the conditions that the build sets. */
const cases: Array<[string, string?, string[]?]> = [
  [conditionMap],
  [conditionMap, "", []],
  [conditionMap, "", ["custom"]],
  [conditionMap, "", ["module"]],
  [conditionMap, "", ["require"]],
  ['{"import":"./a.js"}'],
  ['{"require":"./a.js"}'],
  ['{"browser":"./a.js"}'],
  ['{"browser":"./a.js"}', "", ["browser"]],
  ['{"module-sync":"./a.js"}'],
  ['{"node-addons":"./a.js"}'],
  ['{"node":null,"default":"./a.js"}'],
  ['{"module":null,"default":"./a.js"}'],
  ['{"module":null,"default":"./a.js"}', "", []],
  ['{"node":{"custom":null},"default":"./a.js"}'],
  ['{"node":{"custom":null},"default":"./a.js"}', "", ["custom"]],
  ['{"node":{},"default":"./a.js"}'],
  ['{"node":[],"default":"./a.js"}'],
  ['{"node":[null],"default":"./a.js"}'],
  ['{"node":[null,"./b.js"],"default":"./a.js"}'],
  ['{"node":[null,{"custom":"./b.js"}],"default":"./a.js"}'],
  ['{"node":[{"custom":"./b.js"}],"default":"./a.js"}'],
  ['{"node":["bad","./b.js"],"default":"./a.js"}'],
  ['{"node":"bad","default":"./a.js"}'],
  ['{"node":"./x/../b.js","default":"./a.js"}'],
  ['{"node":"./node_modules/b.js","default":"./a.js"}'],
  ['{"node":5,"default":"./a.js"}'],
  ['{".":"./a.js","default":"./b.js"}'],
  ['"./a.js"'],
  ['["./a.js","./b.js"]'],
  ['"./%61.js"'],
  ['"./a.js"', "/b.js"],
  ['{"./x":"./a.js"}', "/y"],
  ['{"./*":"./*.js","./f/*":null}', "/f/z"],
  ['{"./*":{"node":null},"./f/*":"./f/*.js"}', "/f/z"],
  ['{"./*":"./*.js","./f/z":{"require":"./a.js"}}', "/f/z"],
  ['{"./*":"./f/*.js"}', "/z"],
];

test("the active export target equals the file that esbuild and Node select", async (context) => {
  const root = await nativeRoot(context);
  for (const [index, [exports, tail = "", conditions]] of cases.entries()) {
    const side = path.join(root, String(index));
    const pkg = path.join(side, "node_modules/pkg");
    const manifest = `{"name":"pkg","exports":${exports}}`;
    await write(path.join(pkg, "package.json"), manifest);
    for (const file of [
      ...["types", "custom", "browser", "module", "require", "import"],
      ...["a", "b", "f/z", "node_modules/b"],
    ])
      await write(path.join(pkg, `${file}.js`), "");
    const [parsed] = parsePackageJson(manifest).values("exports");
    const target = (selected: ReadonlySet<string>) =>
      packageExportTarget(pkg, parsed, "." + tail, selected);

    const options: BuildOptions = {
      platform: "node",
      ...(conditions && { conditions }),
    };
    const kinds: ImportKind[] = [
      ...(["import-statement", "dynamic-import", "entry-point"] as const),
      ...(["require-call", "require-resolve", "import-rule"] as const),
    ];
    const native = await esbuildTargets(options, kinds, "pkg" + tail, side);
    for (const [position, kind] of kinds.entries())
      assert.equal(
        target(bundleSelection(options, kind).conditions),
        native[position],
        JSON.stringify([exports, tail, conditions, kind]),
      );

    let required: string | undefined;
    try {
      required = createRequire(path.join(side, "entry.js")).resolve(
        "pkg" + tail,
      );
    } catch {
      // Node selects no file.
    }
    assert.equal(
      target(nodeSelection.conditions),
      required,
      JSON.stringify([exports, tail, "Node"]),
    );
  }
});

test("a folder export selects the same file as esbuild", async (context) => {
  const root = await nativeRoot(context);
  for (const [index, exports] of [
    '{"./f/":"./f/"}',
    '{"./f/":"./f"}',
    '{"./f/":{"node":null,"default":"./f/"}}',
    '{"./":"./","./f/":null}',
  ].entries()) {
    const side = path.join(root, String(index));
    const pkg = path.join(side, "node_modules/pkg");
    const manifest = `{"name":"pkg","exports":${exports}}`;
    await write(path.join(pkg, "package.json"), manifest);
    await write(path.join(pkg, "f/z.js"), "");
    const options: BuildOptions = { platform: "node" };
    const [native] = await esbuildTargets(
      options,
      ["import-statement"],
      "pkg/f/z.js",
      side,
    );
    const [parsed] = parsePackageJson(manifest).values("exports");
    const { conditions } = bundleSelection(options, "import-statement");
    assert.equal(
      packageExportTarget(pkg, parsed, "./f/z.js", conditions),
      native,
      exports,
    );
  }
});

/** The file that esbuild resolves for each kind of import, without a bundle. */
async function esbuildTargets(
  options: BuildOptions,
  kinds: ImportKind[],
  name: string,
  resolveDir: string,
): Promise<Array<string | undefined>> {
  const selected: Array<string | undefined> = [];
  await build({
    ...options,
    stdin: { contents: "" },
    bundle: true,
    write: false,
    plugins: [
      {
        name: "targets",
        setup(builder) {
          builder.onStart(async () => {
            for (const kind of kinds) {
              const result = await builder.resolve(name, { kind, resolveDir });
              selected.push(result.errors.length ? undefined : result.path);
            }
          });
        },
      },
    ],
  });
  return selected;
}
