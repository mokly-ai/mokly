import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { PackageScope } from "../packages/mokly/src/sidecar/package-scope.js";

import {
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const manifests: Record<string, unknown> = {
  "pkg-false": { sideEffects: false },
  "pkg-true": { sideEffects: true },
  "pkg-absent": {},
  "pkg-empty": { sideEffects: [] },
  "pkg-exact": { sideEffects: ["./src/side.js"] },
  "pkg-bare": { sideEffects: ["*.css", "polyfill.js"] },
  "pkg-glob": { sideEffects: ["./src/**/effects/*.js", "./lib/?.js"] },
  "pkg-invalid": { sideEffects: [1, "./ok.js"] },
  "pkg-string": { sideEffects: "yes" },
  "pkg-array": [],
  "pkg-nested": { sideEffects: false },
  "pkg-nested/inner": { sideEffects: true },
};
const files = [
  "pkg-false/index.js",
  "pkg-false/sub/a.js",
  "pkg-true/index.js",
  "pkg-absent/index.js",
  "pkg-empty/index.js",
  "pkg-exact/src/side.js",
  "pkg-exact/src/pure.js",
  "pkg-bare/style.css",
  "pkg-bare/lib/polyfill.js",
  "pkg-bare/lib/plain.js",
  "pkg-glob/src/a/b/effects/e.js",
  "pkg-glob/src/effects/e.js",
  "pkg-glob/src/pure.js",
  "pkg-glob/lib/a.js",
  "pkg-glob/lib/ab.js",
  "pkg-invalid/ok.js",
  "pkg-invalid/other.js",
  "pkg-string/index.js",
  "pkg-array/index.js",
  "pkg-nested/index.js",
  "pkg-nested/inner/x.js",
];

test("side-effect flags match esbuild's own resolver for each manifest shape", async (context) => {
  const root = await nativeRoot(context);
  const modules = path.join(root, "node_modules");
  for (const [directory, manifest] of Object.entries(manifests))
    await write(
      path.join(modules, directory, "package.json"),
      JSON.stringify(manifest),
    );
  for (const file of files) await write(path.join(modules, file), "");
  const scope = new PackageScope();
  const expected = new Map<string, boolean>();
  await build({
    stdin: { contents: "", resolveDir: root },
    write: false,
    logLevel: "silent",
    plugins: [
      {
        name: "esbuild-side-effects",
        setup(builder) {
          builder.onStart(async () => {
            for (const file of files)
              expected.set(
                file,
                (
                  await builder.resolve(path.join(modules, file), {
                    kind: "import-statement",
                    resolveDir: root,
                  })
                ).sideEffects,
              );
          });
        },
      },
    ],
  });
  for (const file of files)
    assert.equal(
      await scope.sideEffects(path.join(modules, file)),
      expected.get(file),
      file,
    );
  assert.ok([...expected.values()].includes(false));
  assert.ok([...expected.values()].includes(true));
});

for (const [manifest, kept] of [
  ['{"sideEffects":true,"sideEffects":false}', true],
  ['{"sideEffects":false,"sideEffects":true}', false],
] as const)
  test(`a compile uses the first repeated side-effect flag: ${manifest}`, async (context) => {
    const root = await nativeRoot(context);
    await write(path.join(root, "package.json"), manifest);
    // A parse option makes Mokly give esbuild the flag of the import.
    await write(
      path.join(root, "tsconfig.json"),
      '{"compilerOptions":{"strict":true}}',
    );
    await write(path.join(root, "entry.mjs"), 'import "./effect.js";');
    await write(path.join(root, "effect.js"), "globalThis.effectRan = 1;");
    const { generation } = await bundle(nativeParams(root), build);
    assert.equal(
      /globalThis\.effectRan = 1;/.test(generation.compiled.code),
      kept,
    );
  });

test("parse settings follow the package type and tsconfig scopes", async (context) => {
  const root = await nativeRoot(context);
  await write(
    path.join(root, "tsconfig.json"),
    '{"compilerOptions":{"strict":true}}',
  );
  await write(path.join(root, "app/package.json"), '{"type":"module"}');
  await write(path.join(root, "lib/package.json"), '{"type":"commonjs"}');
  await write(path.join(root, "node_modules/plain/package.json"), "{}");
  await write(
    path.join(root, "node_modules/typed/package.json"),
    '{"type":"module"}',
  );
  const scope = new PackageScope();
  const settings = async (file: string) =>
    scope.parseSettings(path.join(root, file));
  // Outside node_modules the tsconfig applies to every file.
  assert.equal(await settings("app/entry.tsx"), true);
  assert.equal(await settings("data.json"), true);
  // Inside node_modules only a package type for a JavaScript or TypeScript
  // extension applies; the extension decides for .mjs and .cjs files.
  assert.equal(await settings("node_modules/plain/index.js"), false);
  assert.equal(await settings("node_modules/typed/index.js"), true);
  assert.equal(await settings("node_modules/typed/index.ts"), true);
  assert.equal(await settings("node_modules/typed/index.mjs"), false);
  assert.equal(await settings("node_modules/typed/data.json"), false);
  const bare = new PackageScope();
  const outside = await nativeRoot(context);
  await write(path.join(outside, "lib/package.json"), '{"type":"commonjs"}');
  await write(path.join(outside, "plain/package.json"), "{}");
  await write(path.join(outside, "odd/package.json"), '{"type":"esm"}');
  await write(
    path.join(outside, "config/jsconfig.json"),
    '{"compilerOptions":{"jsx":"react"}}',
  );
  assert.equal(
    await bare.parseSettings(path.join(outside, "lib/x.cts")),
    false,
  );
  assert.equal(await bare.parseSettings(path.join(outside, "lib/x.js")), true);
  assert.equal(
    await bare.parseSettings(path.join(outside, "plain/x.js")),
    false,
  );
  assert.equal(await bare.parseSettings(path.join(outside, "odd/x.js")), false);
  assert.equal(
    await bare.parseSettings(path.join(outside, "config/x.js")),
    true,
  );
});

for (const [config, expected] of [
  ["{}", false],
  ['{"compilerOptions":{"baseUrl":".","paths":{"@/*":["src/*"]}}}', false],
  ['{"compilerOptions":{"module":"NodeNext","lib":["DOM"]}}', false],
  ['{"compilerOptions":{"jsxImportSource":"preact"}}', true],
  ['{"compilerOptions":{"experimentalDecorators":true}}', true],
  ['{"extends":"./base.json"}', true],
  ['{"compilerOptions":{"strict":true},"compilerOptions":{}}', true],
  ['{"compilerOptions":{},"compilerOptions":{"strict":true}}', false],
  ['{"compilerOptions":{}, // comment\n}', false],
  ['{"compilerOptions":{"strict":true,}, // comment\n}', true],
  // Each of these characters ends a line comment for esbuild.
  ['{// 1\r// 2\u2028// 3\u2029"compilerOptions":{"strict":true}\n}', true],
  ['{"compilerOptions":{}', true],
] as const)
  test(`a tsconfig counts its parse options: ${config}`, async (context) => {
    const root = await nativeRoot(context);
    await write(path.join(root, "tsconfig.json"), config);
    assert.equal(
      await new PackageScope().parseSettings(path.join(root, "src/entry.ts")),
      expected,
    );
  });

test("the module fallback check flags each index file that esbuild moves an import to", async (context) => {
  const root = await nativeRoot(context);
  const shapes: Record<string, object | string> = {
    "module-only": { module: "esm.js" },
    "empty-main": { main: "", module: "esm.js" },
    "null-main": { main: null, module: "esm.js" },
    "repeated-main": '{"main":null,"main":"index.js","module":"esm.js"}',
    "missing-main": { main: "missing.js", module: "esm.js" },
    "main-and-module": { main: "index.js", module: "esm.js" },
    "empty-module": { main: "", module: "" },
    exports: { exports: "./esm.js", module: "esm.js" },
  };
  const names = Object.keys(shapes);
  for (const [name, manifest] of Object.entries(shapes)) {
    const directory = path.join(root, "node_modules", name);
    await write(
      path.join(directory, "package.json"),
      typeof manifest === "string" ? manifest : JSON.stringify(manifest),
    );
    await write(path.join(directory, "index.js"), 'module.exports = "main";');
    await write(path.join(directory, "esm.js"), 'export default "module";');
  }
  // Each package is imported by the entry and required by the helper.
  await write(
    path.join(root, "helper.cjs"),
    `module.exports = [${names.map((name) => `require(${JSON.stringify(name)})`).join(", ")}];`,
  );
  await write(
    path.join(root, "entry.mjs"),
    [
      'import helper from "./helper.cjs";',
      ...names.map(
        (name, index) => `import p${index} from ${JSON.stringify(name)};`,
      ),
      `export default [helper, ${names.map((_, index) => `p${index}`).join(", ")}];`,
    ].join("\n"),
  );
  const imports = async (callback: boolean) => {
    const result = await build({
      entryPoints: [path.join(root, "entry.mjs")],
      bundle: true,
      write: false,
      metafile: true,
      platform: "node",
      logLevel: "silent",
      plugins: callback
        ? [
            {
              name: "callback-paths",
              setup(builder) {
                builder.onResolve({ filter: /.*/ }, async (args) => {
                  if (args.pluginData) return undefined;
                  const resolved = await builder.resolve(args.path, {
                    kind: args.kind,
                    resolveDir: args.resolveDir,
                    importer: args.importer,
                    pluginData: true,
                  });
                  return resolved.errors.length
                    ? undefined
                    : {
                        path: resolved.path,
                        sideEffects: resolved.sideEffects,
                      };
                });
              },
            },
          ]
        : [],
    });
    const entry = Object.entries(result.metafile.inputs).find(([file]) =>
      file.endsWith("entry.mjs"),
    )![1];
    return new Map(
      entry.imports.map((edge) => [edge.original, path.resolve(edge.path)]),
    );
  };
  const native = await imports(false);
  const callback = await imports(true);
  const scope = new PackageScope();
  const moved = names.filter((name) => native.get(name) !== callback.get(name));
  for (const name of moved)
    assert.equal(await scope.moduleFallback(native.get(name)!), true, name);
  assert.deepEqual(moved, [
    "module-only",
    "empty-main",
    "null-main",
    "repeated-main",
  ]);
});
