import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";
import { fileDigest } from "../packages/mokly/src/sidecar/file-digests.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";

test("a Vite base maps the repository files that a loader of the project names", async (context) => {
  const hooks = path.join(await nativeRoot(context), "hooks.mjs");
  await write(
    hooks,
    `import { registerHooks } from "node:module";
     import path from "node:path";
     import { pathToFileURL } from "node:url";
     const url = pathToFileURL(path.resolve("virtual.cjs?kind=text")).href;
     registerHooks({
       resolve: (name, context, next) =>
         name === "virtual" ? { url, shortCircuit: true } : next(name, context),
       load: (name, context, next) => name === url
         ? { format: "commonjs", source: 'module.exports = "virtual";', shortCircuit: true }
         : next(name, context),
     });`,
  );
  const fixture = await reviewFixture(context, "base", "vite", {
    ...process.env,
    NODE_OPTIONS: `--import=${pathToFileURL(hooks).href}`,
  });
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom", "esbuild"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/text"), path.join(modules, "text"));
  // A copy, because `tsx` looks up a package from its own real folder.
  await fs.cp("node_modules/tsx", path.join(modules, "tsx"), {
    recursive: true,
  });
  // `tsx` adds a query to the name of each file, and only `tsx` can load an enum.
  await write(
    path.join(modules, "installed/index.js"),
    `const { text } = require("tsx/cjs/api").require("text", __filename);
     module.exports = [text, require("virtual")].join();`,
  );
  const manifest = '{ "name": "text", "main": "dist/index.js" }';
  await write(path.join(head, "packages/text/package.json"), manifest);
  await write(
    path.join(head, "packages/text/dist/index.js"),
    'exports.text = "head";',
  );
  await fixture.write("packages/text/package.json", manifest);
  await fixture.write(
    "packages/text/src/index.ts",
    `import { inner } from "inner";
     enum Text { Main = "base" } export const text = [Text.Main, inner].join();`,
  );
  await write(
    path.join(modules, "inner/package.json"),
    '{ "name": "inner", "main": "index.ts" }',
  );
  await write(
    path.join(modules, "inner/index.ts"),
    `enum Inner { Main = "inner" }
     const file = require.resolve("text/package.json").split("?")[0];
     export const inner = [Inner.Main, file].join();`,
  );
  // Only `tsx` finds this copy above the base, and the installation comes first.
  await write(
    path.join(path.dirname(fixture.root), "node_modules/inner/index.ts"),
    'export const inner: string = "above";',
  );
  // The hook supplies its module, and not this file.
  await fixture.write("virtual.cjs", 'module.exports = "file";');
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("text", 'import text from "installed";'),
  );
  const bundle = await fixture.compile();
  const { repositoryLoads } = await fixture.sidecar.call<Definitions>(
    "describe",
    bundle,
  );
  const { html } = await fixture.render(bundle);
  await fixture.sidecar.call("shutdown");
  const file = path.join(fixture.root, "packages/text/package.json");
  assert.ok(html.includes(`<body>base,inner,${file},virtual</body>`), html);
  assert.deepEqual(
    Object.keys(repositoryLoads?.["node_modules/installed/index.js"] ?? {}),
    ["packages/text/package.json", "packages/text/src/index.ts"],
  );
});

test("a link in a linked package of a Vite base keeps the selected React", async (context) => {
  const fixture = await reviewFixture(context, "base", "vite", {
    ...process.env,
    NODE_OPTIONS: "--preserve-symlinks",
  });
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/text"), path.join(modules, "text"));
  await write(
    path.join(modules, "installed/index.js"),
    'module.exports = require("text");',
  );
  for (const root of [head, fixture.root]) {
    const folder = path.join(root, "packages/text");
    await write(path.join(folder, "package.json"), '{ "name": "text" }');
    await write(
      path.join(folder, "index.js"),
      'module.exports = [require("./alias/react.js"), require(require("node:path").join(__dirname, "full/react.js"))];',
    );
    for (const name of ["alias", "full"]) {
      const source = path.join(folder, "source", name);
      await write(
        path.join(source, "react.js"),
        'module.exports = require("react");',
      );
      await link(source, path.join(folder, name));
    }
  }
  const react = path.join(modules, "react-copy");
  await fs.cp("node_modules/react", react, { recursive: true });
  await fixture.write(
    "vite.config.mjs",
    `export default { resolve: { alias: [
       { find: /^react$/, replacement: ${JSON.stringify(path.join(react, "index.js"))} },
     ] } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "linked.map((copy) => copy === React).join()",
      'import React from "react"; import linked from "installed";',
    ),
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>true,true<\/body>/);
});

test("a Vite config loads a TypeScript workspace package with `tsx`", async (context) => {
  const fixture = await reviewFixture(context);
  const modules = path.join(fixture.root, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom", "esbuild"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await fs.cp("node_modules/tsx", path.join(modules, "tsx"), {
    recursive: true,
  });
  await link(
    path.join(fixture.root, "packages/text"),
    path.join(modules, "text"),
  );
  await fixture.write(
    "packages/text/package.json",
    '{ "name": "text", "main": "index.ts" }',
  );
  await fixture.write(
    "packages/text/index.ts",
    'enum Text { Main = "typed" } export const text: string = Text.Main;',
  );
  await fixture.write(
    "tools/extra.ts",
    `import { more } from "./more.js"; export const extra: string = more;`,
  );
  await fixture.write("tools/more.js", 'export const more = "+";');
  // A folder without a module type gives CommonJS, which `tsx` loads without an importer.
  await fixture.write("tools/common/package.json", "{}");
  await fixture.write(
    "tools/common/index.ts",
    'export const common: string = "-";',
  );
  await fixture.write(
    "vite.config.mjs",
    `import { require } from "tsx/cjs/api";
import { tsImport } from "tsx/esm/api";
const { text } = require("text", import.meta.url);
const { extra } = await tsImport("./tools/extra.ts", import.meta.url);
const common = await tsImport("./tools/common/index.ts", import.meta.url);
export default { define: { TEXT: JSON.stringify(text + extra + common.default.common) } };`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage("TEXT"));
  const bundle = await fixture.compile();
  const { html } = await fixture.render(bundle);
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>typed\+-<\/body>/);
  const { metadataInputs } = bundle.compiled;
  for (const file of [
    "packages/text/index.ts",
    "tools/extra.ts",
    "tools/more.js",
    "tools/common/index.ts",
  ])
    assert.equal(
      metadataInputs[file],
      await fileDigest(path.join(fixture.root, file)),
    );
  // `tsx` takes this file before `tools/more.js`.
  assert.equal(metadataInputs["tools/more.ts"], null);
  assert.deepEqual(
    Object.keys(metadataInputs).filter((file) => file.includes("?")),
    [],
  );
});

test("a file that a setup writes and loads with `tsx` while a PostCSS config loads is no input", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("tools/kept.txt", "");
  await fixture.write(
    "postcss.config.mjs",
    `await new Promise((resolve) => globalThis.postcssLoads(resolve));
export default { plugins: [] };`,
  );
  await fixture.write(
    "vite.config.mjs",
    `import fs from "node:fs";
import { require } from "tsx/cjs/api";
const loads = new Promise((resolve) => { globalThis.postcssLoads = resolve; });
export default {
  plugins: [{
    name: "made",
    async configureServer() {
      const finish = await loads;
      fs.writeFileSync("tools/made.cts", "export const made: number = 1;");
      if (require("./tools/made.cts", import.meta.url).made !== 1) throw new Error("not made");
      finish();
    },
  }],
};`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  const { compiled } = await fixture.compile();
  await fixture.sidecar.call("shutdown");
  assert.deepEqual(
    Object.keys(compiled.metadataInputs).filter((file) =>
      file.startsWith("tools/made"),
    ),
    [],
  );
});

test("a setup error names the file that `tsx` loaded", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("tools/entry.mts", 'import "./broken.mts";');
  await fixture.write(
    "tools/broken.mts",
    'const text: string = "broken"; throw new Error(text);',
  );
  await fixture.write(
    "vite.config.mjs",
    `import { tsImport } from "tsx/esm/api";
await tsImport("./tools/entry.mts", import.meta.url);
export default {};`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await assert.rejects(fixture.compile(), /tools\/broken\.mts: .*broken/s);
});
