import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { ExpectedWrites } from "../packages/mokly/src/generated/sidecar/ExpectedWrites.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { fileDigest } from "../packages/mokly/src/sidecar/file-digests.js";
import { pathState } from "../packages/mokly/src/sidecar/file-states.js";

import { reviewFixture } from "./fixtures/vite_review.js";
import { failure } from "./helpers/failed_lookups.js";
import { link } from "./helpers/native_resolution.js";

const site = "src/site.css";
const other = "src/other.css";
const plain = "src/plain.css";
const made = "tools/made.cjs";
const unexpected = { files: [] };

/** A PostCSS config whose plugin gives each colour the value of `color`. */
const postcss = (color: string) => `
  const fs = require("node:fs");
  module.exports = { plugins: [{ postcssPlugin: "late", async Once(root) {
    const colors = [];
    root.walkDecls("color", (declaration) => colors.push(declaration));
    for (const declaration of colors) declaration.value = ${color};
  } }] };`;

const files = {
  [site]: ".site { color: teal }",
  [other]: ".other { color: teal }",
  [plain]: ".plain { margin: 0 }",
  "tools/color.cjs": 'exports.color = require("./inner.cjs");',
  "tools/inner.cjs": 'module.exports = "navy";',
};

async function lateStylesheets(
  context: TestContext,
  sources: Record<string, string>,
  side: "head" | "base" = "head",
) {
  const fixture = await reviewFixture(context, side);
  for (const [file, text] of Object.entries({ ...files, ...sources }))
    await fixture.write(file, text);
  return {
    root: fixture.root,
    write: fixture.write,
    digest: (file: string) => fileDigest(path.join(fixture.root, file)),
    transform: (file = site, expectedWrites?: ExpectedWrites) =>
      fixture.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: { ...fixture.params, entryFiles: [] },
        stylesheet: file,
        file: path.join(fixture.root, file),
        ...(expectedWrites && { expectedWrites }),
      }),
    shutdown: () => fixture.sidecar.call("shutdown"),
  };
}

const late = 'require("./tools/color.cjs").color';
const lateFiles = ["tools/color.cjs", "tools/inner.cjs"];
const module = {
  "tools/color.mjs":
    'import color from "./inner.cjs"; await 0; export { color };',
};

for (const [name, sources, inputs] of [
  ["requires", { "postcss.config.cjs": postcss(late) }, lateFiles],
  [
    "requires in a Vite config",
    {
      "vite.config.mjs": `import { createRequire } from "node:module";
        const require = createRequire(import.meta.url);
        export default { css: { postcss: { plugins: [{ postcssPlugin: "late",
          Declaration(node) { if (node.prop === "color") node.value = ${late}; } }] } } };`,
    },
    lateFiles,
  ],
  [
    "imports",
    {
      "postcss.config.cjs": postcss(
        '(await import("./tools/color.mjs")).color',
      ),
      ...module,
    },
    ["tools/color.mjs", "tools/inner.cjs"],
  ],
  [
    "imports through a generated module",
    {
      "postcss.config.cjs": postcss(
        '(await import("data:text/javascript," + encodeURIComponent("export * from " + JSON.stringify(require("node:url").pathToFileURL(__dirname + "/tools/color.mjs").href)))).color',
      ),
      ...module,
    },
    ["tools/color.mjs", "tools/inner.cjs"],
  ],
  [
    "requires again after it cleared the cache",
    {
      "postcss.config.cjs": postcss(
        `(delete require.cache[require.resolve("./tools/color.cjs")], ${late})`,
      ),
    },
    lateFiles,
  ],
  [
    "requires for the lightningcss transformer",
    {
      "vite.config.mjs": `import { createRequire } from "node:module";
        const require = createRequire(import.meta.url);
        const value = () => ${late};
        export default { css: { transformer: "lightningcss", lightningcss: { visitor: {
          Color: () => value() && { type: "rgb", r: 0, g: 0, b: 128, alpha: 1 } } } } };`,
    },
    lateFiles,
  ],
] as const)
  for (const side of ["head", "base"] as const)
    test(`a file that a stylesheet plugin of the ${side} ${name} is an input of its stylesheets alone`, async (context) => {
      const { digest, transform, shutdown } = await lateStylesheets(
        context,
        sources,
        side,
      );
      for (const file of [site, other, site]) {
        const { text, metadataInputs, lateInputs } = await transform(file);
        assert.match(text, /navy|#000080/u);
        assert.deepEqual(lateInputs?.sort(), [...inputs]);
        for (const input of inputs)
          assert.equal(metadataInputs[input], await digest(input));
      }
      const { metadataInputs, lateInputs } = await transform(plain);
      assert.equal(lateInputs, undefined);
      for (const input of inputs) assert.ok(!(input in metadataInputs));
      await shutdown();
    });

test("a stylesheet gets only the files of the query that its plugin imports", async (context) => {
  const { transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss(
      '(await import("./tools/theme.mjs?" + (root.source.input.file.includes("site") ? "dark" : "light"))).color',
    ),
    "tools/theme.mjs": `const name = import.meta.url.split("?")[1];
      export const { color } = await import("./" + name + ".mjs");`,
    "tools/dark.mjs": 'export const color = "navy";',
    "tools/light.mjs": 'export const color = "teal";',
  });
  for (const [file, theme] of [
    [site, "tools/dark.mjs"],
    [other, "tools/light.mjs"],
    [site, "tools/dark.mjs"],
  ] as const) {
    const { lateInputs } = await transform(file);
    assert.deepEqual(lateInputs?.sort(), [theme, "tools/theme.mjs"]);
  }
  await shutdown();
});

test("a stylesheet gets what a CommonJS module that exports an ES module loaded for another one", async (context) => {
  const { transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss(
      '(await (root.source.input.file.includes("site") ? require("./tools/wrapper.cjs") : import("./tools/wrapper.cjs?late")), "navy")',
    ),
    "tools/wrapper.cjs": `import("./inner.cjs"); module.exports = require("./plain.mjs");`,
    "tools/plain.mjs": "export {};",
  });
  const files = ["inner.cjs", "plain.mjs", "wrapper.cjs"];
  const inputs = files.map((file) => `tools/${file}`);
  for (const file of [site, other])
    assert.deepEqual((await transform(file)).lateInputs?.sort(), inputs);
  await shutdown();
});

test("the failed lookups hold a module that a stylesheet plugin loaded before it failed", async (context) => {
  const { root, transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss(`${late}.missing.name`),
  });
  const { lookups } = await failure(transform());
  for (const file of lateFiles)
    assert.equal(lookups[file], pathState(path.join(root, file)), file);
  await shutdown();
});

test("a stylesheet whose plugin gets a builtin module in place of a late file has no late file", async (context) => {
  const { transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": `const { registerHooks } = require("node:module");
      const late = require("node:path").join(__dirname, "tools/color.cjs");
      let builtin;
      registerHooks({ resolve: (specifier, context, next) =>
        next(specifier !== "virtual-color" ? specifier : builtin ? "node:path" : late, context) });
      ${postcss('(builtin = root.source.input.file.includes("other.css"), delete require.cache[late], require("virtual-color").color ?? "olive")')}`,
  });
  assert.deepEqual((await transform(site)).lateInputs?.sort(), lateFiles);
  const { text, lateInputs } = await transform(other);
  assert.match(text, /olive/u);
  assert.equal(lateInputs, undefined);
  await shutdown();
});

test("a late package name also makes the manifest of the workspace package an input", async (context) => {
  const { root, transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss('require("./tools/load.cjs")()'),
    "tools/load.cjs": 'module.exports = () => require("color").color;',
    "packages/color/package.json": '{ "name": "color", "main": "index.js" }',
    "packages/color/index.js": 'exports.color = "navy";',
  });
  await link(
    path.join(root, "packages/color"),
    path.join(root, "tools/node_modules/color"),
  );
  const { text, lateInputs } = await transform();
  assert.match(text, /navy/u);
  assert.deepEqual(lateInputs?.sort(), [
    "packages/color/index.js",
    "packages/color/package.json",
    "tools/load.cjs",
  ]);
  await shutdown();
});

test("a late require that finds no file makes its candidates absent inputs", async (context) => {
  const { transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss(
      '(() => { try { return require("./tools/none"); } catch { return "navy"; } })()',
    ),
  });
  const { text, metadataInputs } = await transform();
  assert.match(text, /navy/u);
  for (const candidate of ["tools/none", "tools/none.js", "tools/none.json"])
    assert.equal(metadataInputs[candidate], null);
  await shutdown();
});

test("an edit of a late file needs a fresh worker", async (context) => {
  const { transform, write, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss(late),
  });
  await transform(site, unexpected);
  await transform(other, unexpected);
  await write("tools/inner.cjs", 'module.exports = "maroon";');
  await assert.rejects(transform(site, unexpected), {
    code: "fresh-worker-required",
  });
  await shutdown();
});

const writer = `(fs.writeFileSync(__dirname + "/${made}",
  'exports.color = "navy"; // ' + process.hrtime.bigint()), require("./${made}").color)`;

for (const [name, source] of [
  ["writes", writer],
  ["resolves and writes", `(require.resolve("./${made}"), ${writer})`],
])
  for (const expectedWrites of [undefined, unexpected])
    test(`a late file that the plugin ${name} first is no input ${expectedWrites ? "in Serve" : "in a build"}`, async (context) => {
      const { transform, shutdown } = await lateStylesheets(context, {
        "postcss.config.cjs": postcss(source!),
        ...(source !== writer && { [made]: 'exports.color = "teal";' }),
      });
      const { text, metadataInputs } = await transform(site, expectedWrites);
      assert.match(text, /navy/u);
      assert.ok(!(made in metadataInputs));
      await shutdown();
    });

test("a build keeps the first state of a late file that a plugin writes after its use", async (context) => {
  const { digest, transform, shutdown } = await lateStylesheets(context, {
    "postcss.config.cjs": postcss(
      `((color) => (fs.writeFileSync(__dirname + "/${made}", "// " + process.hrtime.bigint()), color))(require("./${made}").color)`,
    ),
    [made]: 'exports.color = "navy";',
  });
  const first = await digest(made);
  for (const file of [site, other, site])
    assert.equal((await transform(file)).metadataInputs[made], first);
  await shutdown();
});

test("a late file that another stylesheet writes is no input of a stylesheet that loads it", async (context) => {
  const { digest, write, transform, shutdown } = await lateStylesheets(
    context,
    {
      "postcss.config.cjs": postcss(`require("./${made}").color`),
      [made]: 'exports.color = "navy";',
    },
  );
  await transform(site, unexpected);
  await write(made, 'exports.color = "navy"; // again');
  const { text, metadataInputs } = await transform(other, {
    files: [made],
    states: { [made]: await digest(made) },
  });
  assert.match(text, /navy/u);
  assert.ok(!(made in metadataInputs));
  await shutdown();
});
