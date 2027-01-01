import assert from "node:assert/strict";
import test from "node:test";

import {
  config,
  entry,
  lateModules,
  made,
  transform,
  unexpected,
} from "./fixtures/vite_late_modules.js";
import { reviewPage } from "./fixtures/vite_review.js";

const virtual = (color: string) => `
  resolveId: (id) => id === "virtual:color" ? "\\0color" : undefined,
  load: (id) => id === "\\0color"
    ? "export const color = " + JSON.stringify(${color}) : undefined,`;

const late = 'load("./tools/color.cjs").color';
const lateFiles = ["tools/color.cjs", "tools/inner.cjs"];

for (const [name, sources, inputs] of [
  ["requires", { "vite.config.mjs": config(transform(late)) }, lateFiles],
  [
    "imports",
    {
      "vite.config.mjs": config(
        transform(
          '(await import(new URL("./tools/color.mjs", import.meta.url).href)).color',
        ),
      ),
      "tools/color.mjs":
        'import color from "./inner.cjs"; await 0; export { color };',
    },
    ["tools/color.mjs", "tools/inner.cjs"],
  ],
  [
    "requires for a virtual module",
    {
      "vite.config.mjs": config(virtual(late)),
      [entry]: reviewPage("color", 'import { color } from "virtual:color";'),
    },
    lateFiles,
  ],
] as const)
  for (const side of ["head", "base"] as const)
    test(`a file that a module plugin of the ${side} ${name} is an input of the bundle`, async (context) => {
      const { bundle, digest, render, shutdown } = await lateModules(
        context,
        sources,
        side,
      );
      for (let request = 0; request < 2; request++) {
        const built = await bundle();
        for (const input of inputs)
          assert.equal(
            built.compiled.metadataInputs[input],
            await digest(input),
            input,
          );
        assert.match((await render(built)).html!, /navy/u);
      }
      await shutdown();
    });

test("a late require of a module plugin that finds no file makes its candidates absent inputs", async (context) => {
  const { bundle, shutdown } = await lateModules(context, {
    "vite.config.mjs": config(
      transform(
        '(() => { try { return load("./tools/none"); } catch { return "navy"; } })()',
      ),
    ),
  });
  const { metadataInputs } = (await bundle()).compiled;
  for (const candidate of ["tools/none", "tools/none.js", "tools/none.json"])
    assert.equal(metadataInputs[candidate], null);
  await shutdown();
});

for (const [name, file, input] of [
  ["a file address", "tools/none.mjs", "tools/none.mjs"],
  ["an address with a query", "tools/none.mjs?t=1", "tools/none.mjs"],
  ["an address that names no path", "tools%2Fnone.mjs", undefined],
] as const)
  test(`a plugin can handle a late import of ${name} that finds no file`, async (context) => {
    const { bundle, render, shutdown } = await lateModules(context, {
      "vite.config.mjs": config(
        transform(
          `(await import(new URL("./${file}", import.meta.url).href).catch(() => ({ color: "navy" }))).color`,
        ),
      ),
    });
    const built = await bundle();
    assert.match((await render(built)).html!, /navy/u);
    if (input) assert.equal(built.compiled.metadataInputs[input], null);
    await shutdown();
  });

test("a file whose address a module plugin only resolves is no input", async (context) => {
  const { bundle, shutdown } = await lateModules(context, {
    "vite.config.mjs": config(
      transform('import.meta.resolve("./tools/color.cjs") && "navy"'),
    ),
  });
  const { metadataInputs } = (await bundle()).compiled;
  for (const input of lateFiles) assert.ok(!(input in metadataInputs));
  await shutdown();
});

test("a late file of an expected write that no plugin makes stays an input", async (context) => {
  const { bundle, digest, shutdown } = await lateModules(context, {
    "vite.config.mjs": config(transform(late)),
  });
  const { metadataInputs } = (await bundle({ files: lateFiles })).compiled;
  for (const input of lateFiles)
    assert.equal(metadataInputs[input], await digest(input));
  await shutdown();
});

test("a late file that only a stylesheet of a bundle loads is no input after an expected write", async (context) => {
  const { bundle, digest, write, shutdown } = await lateModules(context, {
    "postcss.config.cjs": `module.exports = { plugins: [{ postcssPlugin: "late",
      Declaration(node) { node.value = ${late.replace("load", "require")}; } }] };`,
    "src/review.css": ".review { --color: teal }",
    [entry]: reviewPage("css", 'import css from "./review.css?inline";'),
  });
  const { metadataInputs } = (await bundle(unexpected)).compiled;
  for (const input of lateFiles)
    assert.equal(metadataInputs[input], await digest(input));
  await write("src/review.css", ".review { --color: red }");
  const { compiled } = await bundle({ files: lateFiles });
  for (const input of lateFiles) assert.ok(!(input in compiled.metadataInputs));
  await shutdown();
});

test("a late file that a module plugin keeps in a variable stays an input of later bundles", async (context) => {
  const { bundle, digest, write, shutdown } = await lateModules(context, {
    "vite.config.mjs": config(transform(`(kept ??= ${late})`), "let kept;"),
  });
  await bundle(unexpected);
  await write(entry, reviewPage('__COLOR__ + "edited"'));
  const { metadataInputs } = (await bundle(unexpected)).compiled;
  for (const input of lateFiles)
    assert.equal(metadataInputs[input], await digest(input));
  await write("tools/inner.cjs", 'module.exports = "maroon";');
  await assert.rejects(bundle(unexpected), { code: "fresh-worker-required" });
  await shutdown();
});

test("a late file that one setup loaded is an input of another one that shares the plugin", async (context) => {
  const other = "other/src/review.mockup.ts";
  const setup = (folder: string) => `import { late } from "${folder}/late.mjs";
    export default { plugins: [late] };`;
  const { bundle, digest, params, write, shutdown } = await lateModules(
    context,
    {
      "vite.config.mjs": setup("./tools"),
      "other/vite.config.mjs": setup("../tools"),
      [other]: reviewPage("__COLOR__"),
      "tools/late.mjs": `import { createRequire } from "node:module";
        const load = createRequire(import.meta.url);
        let kept;
        export const late = { name: "late", enforce: "pre",
          ${transform('(kept ??= load("./color.cjs").color)')} };`,
    },
  );
  params.parts = [{}, { dir: "other" }];
  params.fileParts = { [entry]: 0, [other]: 1 };
  await bundle();
  params.entryFiles = [other];
  await write(other, reviewPage('__COLOR__ + "edited"'));
  const { metadataInputs } = (await bundle()).compiled;
  for (const input of lateFiles)
    assert.equal(metadataInputs[input], await digest(input));
  await shutdown();
});

for (const expectedWrites of [undefined, unexpected])
  for (const [name, source] of [
    [
      "the plugin",
      config(
        transform(
          `(write('exports.color = "navy";'), load("./${made}").color)`,
        ),
      ),
    ],
    [
      "the Vite config",
      config(
        transform(`load("./${made}").color`),
        `write('exports.color = "navy";');`,
      ),
    ],
  ] as const)
    test(`a late file that ${name} writes first is no input of a bundle ${expectedWrites ? "in Serve" : "in a build"}`, async (context) => {
      const { bundle, render, shutdown } = await lateModules(context, {
        "vite.config.mjs": source,
      });
      const built = await bundle(expectedWrites);
      assert.match((await render(built)).html!, /navy/u);
      assert.ok(!(made in built.compiled.metadataInputs));
      await shutdown();
    });

test("a build keeps the first state of a late file that a module plugin writes after its use", async (context) => {
  const { bundle, digest, write, shutdown } = await lateModules(context, {
    "vite.config.mjs": config(
      transform(
        `((color) => (write('exports.color = "maroon";'), color))(load("./${made}").color)`,
      ),
    ),
    [made]: 'exports.color = "navy";',
  });
  const first = await digest(made);
  assert.equal((await bundle()).compiled.metadataInputs[made], first);
  await write(entry, reviewPage('__COLOR__ + "edited"'));
  assert.equal((await bundle()).compiled.metadataInputs[made], first);
  await shutdown();
});

const part = "src/part.mjs";
const source = (color: string) => `export const color = "${color}";`;
const selfImport = (query: string) => ({
  "vite.config.mjs": config(`async transform(code, id) {
    if (!id.endsWith("/part.mjs")) return;
    const { color } = await import("file://" + id + "?t=" + ${query});
    return code + "export const loaded = " + JSON.stringify(color);
  }`),
  [entry]: reviewPage("loaded", 'import { loaded } from "./part.mjs";'),
  [part]: source("navy"),
});

test("a new query of a late CommonJS file keeps the state that Node shares", async (context) => {
  const { bundle, digest, shutdown } = await lateModules(context, {
    "vite.config.mjs": config(
      transform(
        `(load("./${made}"), write('exports.color = "maroon";'), (await import(new URL("./${made}?t=1", import.meta.url).href)).default.color)`,
      ),
    ),
    [made]: 'exports.color = "navy";',
  });
  const first = await digest(made);
  const { metadataInputs } = (await bundle()).compiled;
  assert.equal(metadataInputs[made], first);
  await shutdown();
});

test("a module that its plugin imports with a new query needs no fresh worker", async (context) => {
  const { bundle, render, write, shutdown } = await lateModules(
    context,
    selfImport("process.hrtime.bigint()"),
  );
  for (const color of ["navy", "maroon"]) {
    await write(part, source(color));
    const built = await bundle(unexpected);
    assert.match((await render(built)).html!, new RegExp(color, "u"));
  }
  await shutdown();
});

test("a module that its plugin imports with an equal query needs a fresh worker", async (context) => {
  const { bundle, write, shutdown } = await lateModules(
    context,
    selfImport("1"),
  );
  await bundle(unexpected);
  await write(part, source("maroon"));
  await assert.rejects(bundle(unexpected), { code: "fresh-worker-required" });
  await shutdown();
});

test("a module of the page that a plugin also requires is an input of the other pages", async (context) => {
  const data = "src/data.json";
  const { bundle, digest, params, write, shutdown } = await lateModules(
    context,
    {
      "vite.config.mjs": config(transform(`load("./${data}").color`)),
      [data]: '{ "color": "navy" }',
    },
  );
  await write(
    "src/other.mockup.ts",
    reviewPage("data.color", 'import data from "./data.json";'),
  );
  params.entryFiles.push("src/other.mockup.ts");
  const { compiled } = await bundle();
  assert.equal(compiled.metadataInputs[data], await digest(data));
  await shutdown();
});
