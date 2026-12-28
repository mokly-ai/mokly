import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { fileState } from "../packages/mokly/src/sidecar/file-states.js";
import { missingImports } from "../packages/mokly/src/sidecar/missing-imports.js";
import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";

import { testViteVersions, viteFixture } from "./fixtures/vite/support.js";
import type { ViteTestPackage } from "./fixtures/vite/support.js";
import { failure } from "./helpers/failed_lookups.js";
import { nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

const SCREEN = "src/screen.mockup.tsx";

/** The error and the lookups of a Vite bundle, or of one stylesheet, of a project with `files`. */
async function failed(
  context: TestContext,
  vite: ViteTestPackage,
  files: Record<string, string>,
  stylesheet?: string,
) {
  const { root, params } = await viteFixture(context, vite);
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const request =
    stylesheet === undefined
      ? sidecar.call("bundle", params)
      : sidecar.call("transformViteCss", {
          setup: params,
          stylesheet,
          file: path.join(root, stylesheet),
        });
  return { root, ...(await failure(request)) };
}

const ALIAS = `export default { resolve: {
  alias: { "@lib": import.meta.dirname + "/lib" },
  extensions: [".view.ts"],
} };`;

for (const [name, specifier, config, repairs] of [
  [
    "a relative import",
    "../lib/new/gone",
    "export default {};",
    [
      "lib/new/gone.ts",
      "lib/new/gone.mts",
      "lib/new/gone/index.tsx",
      "lib/new/gone/package.json",
    ],
  ],
  [
    "the source of a JavaScript name",
    "../lib/gone.js",
    "export default {};",
    ["lib/gone.js", "lib/gone.ts", "lib/gone.tsx"],
  ],
  [
    "a file without its query",
    "../lib/gone.svg?raw",
    "export default {};",
    ["lib/gone.svg"],
  ],
  [
    "a path from the root",
    "/lib/new/gone",
    "export default {};",
    ["lib/new/gone.ts"],
  ],
  [
    "the export of a folder",
    "../lib/card",
    "export default {};",
    ["lib/card/generated/card.mjs"],
  ],
  [
    "the path of an alias, with the extensions of the project",
    "@lib/new/gone",
    ALIAS,
    ["lib/new/gone.view.ts", "lib/new/gone/index.view.ts"],
  ],
] as const)
  testViteVersions(
    `a failed Vite bundle names ${name}`,
    async (context, vite) => {
      const { root, message, lookups } = await failed(context, vite, {
        "vite.config.ts": config,
        "lib/card/package.json": '{"exports":"./generated/card.mjs"}',
        [SCREEN]: `import value from ${JSON.stringify(specifier)};\nexport default value;`,
      });
      assert.match(message, /^src\/screen\.mockup\.tsx: vite/);
      assert.equal(lookups[SCREEN], fileState(path.join(root, SCREEN)));
      for (const file of repairs) assert.equal(lookups[file], null, file);
      if (config === ALIAS) assert.ok(!("lib/new/gone.ts" in lookups));
    },
  );

testViteVersions(
  "a failed Vite bundle names the target of a stylesheet import",
  async (context, vite) => {
    const { message, lookups } = await failed(context, vite, {
      "vite.config.ts": "export default {};",
      "src/inline.css": '@import "theme/gone";',
      [SCREEN]: 'import css from "./inline.css?inline";\nexport default css;',
    });
    assert.match(message, /ENOENT.*'theme\/gone'/);
    assert.equal(lookups["src/theme/gone"], null);
    assert.equal(lookups["src/theme/gone.css"], null);
    assert.equal(lookups["src/theme/gone/index.css"], null);
    assert.ok(!("src/theme/gone.ts" in lookups));
  },
);

testViteVersions(
  "a failed stylesheet transform names what it read and the target of its import",
  async (context, vite) => {
    const { root, message, lookups } = await failed(
      context,
      vite,
      {
        "vite.config.ts": "export default {};",
        "src/view.css": '@import "./theme/read.css";',
        "src/theme/read.css": '@import "../new/gone.css";',
      },
      "src/view.css",
    );
    assert.match(message, /^Vite plugin vite:css failed for src\/view\.css: /);
    assert.equal(lookups["src/new/gone.css"], null);
    for (const file of ["src/theme/read.css", "vite.config.ts"])
      assert.equal(lookups[file], fileState(path.join(root, file)), file);
  },
);

testViteVersions(
  "a failed stylesheet transform names the files that a plugin reported",
  async (context, vite) => {
    const { root, lookups } = await failed(
      context,
      vite,
      {
        "vite.config.ts": `export default { plugins: [{
          name: "data",
          enforce: "pre",
          transform(code, id) {
            if (!id.includes("view.css")) return;
            this.addWatchFile(import.meta.dirname + "/data/color.txt");
            this.addWatchFile(import.meta.dirname + "/data/gone.txt");
            throw new Error("rejected");
          },
        }] };`,
        "data/color.txt": "bad",
        "src/view.css": ".card { color: teal }",
      },
      "src/view.css",
    );
    const reported = "data/color.txt";
    assert.equal(lookups[reported], fileState(path.join(root, reported)));
    assert.equal(lookups["data/gone.txt"], null);
  },
);

testViteVersions(
  "a failed load of a stylesheet names no file of its earlier transform",
  async (context, vite) => {
    const { root, params } = await viteFixture(context, vite);
    for (const [file, text] of Object.entries({
      "vite.config.ts": `import fs from "node:fs";
        const file = (name) => import.meta.dirname + "/data/" + name;
        let loads = 0;
        export default { plugins: [{
          name: "data",
          enforce: "pre",
          load(id) {
            if (!id.includes("view.css") || (loads += 1) === 1) return;
            fs.writeFileSync(file("color.txt"), "new");
            this.addWatchFile(file("color.txt"));
            throw new Error("rejected");
          },
          transform(code, id) {
            if (!id.includes("view.css")) return;
            this.addWatchFile(file("color.txt"));
            this.addWatchFile(file("earlier.txt"));
          },
        }] };`,
      "data/color.txt": "old",
      "data/earlier.txt": "",
      "src/view.css": ".card { color: teal }",
    }))
      await write(path.join(root, file), text);
    const sidecar = startSidecar(context);
    await sidecar.call("hello");
    const transform = () =>
      sidecar.call("transformViteCss", {
        setup: params,
        stylesheet: "src/view.css",
        file: path.join(root, "src/view.css"),
      });
    await transform();
    const { message, lookups } = await failure(transform());
    assert.match(message, /rejected/);
    const reported = "data/color.txt";
    assert.equal(lookups[reported], fileState(path.join(root, reported)));
    assert.ok(!("data/earlier.txt" in lookups));
  },
);

for (const [name, rule, folder, type] of [
  ["a folder", '@use "../lib/card"', "lib/card", "scss"],
  [
    "a local folder that a bare name selects",
    '@import "card"',
    "src/card",
    "css",
  ],
] as const)
  test(`a failed stylesheet transform names the export of ${name}`, async (context) => {
    const { lookups } = await failed(
      context,
      "vite",
      {
        "vite.config.ts": "export default {};",
        [`${folder}/package.json`]: `{"exports":"./generated/card.${type}"}`,
        [`src/view.${type}`]: `${rule};`,
      },
      `src/view.${type}`,
    );
    assert.equal(lookups[`${folder}/generated/card.${type}`], null);
  });

test("a failed Vite bundle names the partial that Sass misses", async (context) => {
  const { lookups } = await failed(context, "vite", {
    "vite.config.ts": "export default {};",
    "src/inline.scss": '@use "theme/gone";',
    [SCREEN]: 'import css from "./inline.scss?inline";\nexport default css;',
  });
  assert.equal(lookups["src/theme/_gone.scss"], null);
  assert.equal(lookups["src/theme/gone/_index.scss"], null);
});

// Vite 8.1.7 checks the file itself, and then reports a missing package.
test("a failed Vite bundle names the target of a tsconfig path", async (context) => {
  const { lookups } = await failed(context, "vite", {
    "vite.config.ts": "export default { resolve: { tsconfigPaths: true } };",
    "tsconfig.json": '{"compilerOptions":{"paths":{"@paths/*":["./lib/*"]}}}',
    [SCREEN]: 'import value from "@paths/new/gone";\nexport default value;',
  });
  assert.equal(lookups["lib/new/gone.ts"], null);
});

test("a package that Vite misses names no path of a module", async (context) => {
  const { lookups } = await failed(context, "vite", {
    "vite.config.ts": "export default {};",
    [SCREEN]: 'import value from "gone/part";\nexport default value;',
  });
  assert.ok(!("src/gone/part.ts" in lookups));
});

test("a path with a prefix names the files that Sass tries", async (context) => {
  const root = await nativeRoot(context);
  const paths = await ModulePaths.create(bundleParams({ sourceRoot: root }));
  const { files } = missingImports(paths);
  missingImports(paths).recordPath(path.join(root, "theme"), {
    mainFields: [],
    resolveExtensions: [".scss"],
    prefix: "_",
  });
  assert.deepEqual(
    [...files].map(([file, state]) => [path.relative(root, file), state]),
    [
      "theme",
      "theme.scss",
      "theme/package.json",
      "theme/index.scss",
      "theme/_index.scss",
      "_theme",
      "_theme.scss",
      "_theme/package.json",
      "_theme/index.scss",
      "_theme/_index.scss",
    ].map((file) => [file.split("/").join(path.sep), null]),
  );
});

test("many missing paths record the places of the first ones", async (context) => {
  const root = await nativeRoot(context);
  const paths = await ModulePaths.create(bundleParams({ sourceRoot: root }));
  const missing = missingImports(paths);
  const settings = { mainFields: [], resolveExtensions: [".ts"] };
  for (let index = 0; index < 1000; index += 1)
    missing.recordPath(path.join(root, `gone${index}`), settings);
  assert.equal(missing.files.get(path.join(root, "gone0.ts")), null);
  assert.ok(missing.files.size < 1000);
});
