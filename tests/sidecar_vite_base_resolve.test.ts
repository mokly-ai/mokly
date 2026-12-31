import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import type { Definitions } from "../packages/mokly/src/generated/sidecar/Definitions.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";

/** A base whose installation and `color` workspace package are in the working tree. */
async function baseFixture(context: TestContext, env = process.env) {
  const fixture = await reviewFixture(context, "base", "vite", env);
  const [head] = fixture.params.repositoryRoots;
  assert.ok(head);
  fixture.params.moduleResolution.packageRoots.unshift(head);
  const modules = path.join(head, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await link(path.join(head, "packages/color"), path.join(modules, "color"));
  for (const [root, color] of [
    [head, "blue"],
    [fixture.root, "red"],
  ] as const) {
    const folder = path.join(root, "packages/color");
    await write(path.join(folder, "package.json"), '{ "name": "color" }');
    await write(path.join(folder, "index.js"), plugin("--color", color));
  }
  await write(path.join(modules, "size/index.js"), plugin("--size", "2"));
  await fixture.write("src/review.css", "body { --color: x; --size: x; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("css", 'import css from "./review.css?inline";'),
  );
  return { ...fixture, head, modules };
}

function plugin(property: string, value: string): string {
  return `module.exports = () => ({
  postcssPlugin: ${JSON.stringify(property)},
  Declaration(node) {
    if (node.prop === ${JSON.stringify(property)}) node.value = ${JSON.stringify(value)};
  },
});
module.exports.postcss = true;`;
}

test("a Vite base loads the PostCSS plugins that a config names as text", async (context) => {
  const fixture = await baseFixture(context);
  await fixture.write(
    "postcss.config.cjs",
    "module.exports = { plugins: { color: {}, size: {} } };",
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>body { --color: red; --size: 2; }<\/body>/);
});

test("a PostCSS plugin that no installation of a Vite base has keeps the error of Node", async (context) => {
  const fixture = await baseFixture(context);
  await fixture.write(
    "postcss.config.cjs",
    'module.exports = { plugins: { "no-plugin": {} } };',
  );
  await assert.rejects(
    fixture.compile(),
    /Loading PostCSS Plugin failed: Cannot find module 'no-plugin'/,
  );
});

test("`require.resolve` on a Vite base gives the repository files of the base", async (context) => {
  const fixture = await baseFixture(context);
  const files = `[
  require.resolve("color"),
  require.resolve("color", { paths: ["/no-folder", __dirname] }),
  require.resolve("size", { paths: undefined }),
]`;
  await write(
    path.join(fixture.modules, "installed/index.js"),
    `module.exports = ${files};`,
  );
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
const [require, __dirname] = [createRequire(import.meta.url), import.meta.dirname];
export default { define: { FILES: JSON.stringify(${files}) } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      'FILES.concat(installed).join("|")',
      'import installed from "installed";',
    ),
  );
  const bundle = await fixture.compile();
  const { repositoryLoads } = await fixture.sidecar.call<Definitions>(
    "describe",
    bundle,
  );
  const { html } = await fixture.render(bundle);
  await fixture.sidecar.call("shutdown");
  const color = path.join(fixture.root, "packages/color/index.js");
  const size = path.join(fixture.modules, "size/index.js");
  const expected = [color, color, size, color, color, size].join("|");
  assert.ok(html.includes(`<body>${expected}</body>`), html);
  assert.deepEqual(
    Object.keys(repositoryLoads?.["node_modules/installed/index.js"] ?? {}),
    ["packages/color/index.js"],
  );
});

test("`require.resolve` on a Vite base keeps the conditions, the caller, and the resolver of the project", async (context) => {
  const preload = path.join(await nativeRoot(context), "preload.cjs");
  // Next.js replaces this function too, and it can give the name of a builtin module.
  await write(
    preload,
    `const Module = require("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = (request, parent, ...rest) => {
  // tsx keeps its query in the name of a file.
  const [query] = /[?]namespace=.*/.exec(parent?.filename) ?? [""];
  return request === "alias" ? "fs" : native.call(Module, request, parent, ...rest) + query;
};`,
  );
  const fixture = await baseFixture(context, {
    ...process.env,
    NODE_OPTIONS: `--conditions=review --require=${preload}`,
  });
  const other = path.join(fixture.modules, "other");
  await write(path.join(other, "package.json"), '{ "name": "other" }');
  await write(path.join(other, "index.js"), "");
  await fixture.write(
    "packages/color/package.json",
    '{ "name": "color", "imports": { "#own": "./own.js", "#choice": { "review": "size", "default": "other" } } }',
  );
  await fixture.write("packages/color/own.js", "");
  await fixture.write(
    "packages/color/index.js",
    `const name = (file) => file.split(/[\\\\/]/).slice(-2).join("/");
module.exports = [
  name(require.resolve("#choice")),
  name(require.resolve("#own", { paths: [${JSON.stringify(other)}] })),
  require.resolve("alias"),
].join();`,
  );
  // A tool that calls the internal function itself, such as an instrumentation, gets its answer.
  await write(
    path.join(fixture.modules, "installed/index.js"),
    `const Module = require("node:module");
const files = [
  Module._resolveFilename("color", module),
  Module._resolveFilename("color", module, false),
  Module.createRequire(__filename + "?namespace=1").resolve("color"),
];
const root = ${JSON.stringify(path.dirname(fixture.modules))};
module.exports = [require("color"), ...files.map((file) => require("node:path").relative(root, file))].join();`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("installed", 'import installed from "installed";'),
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  const color = "packages/color/index.js";
  const mapped = `../${path.basename(fixture.root)}/${color}?namespace=1`;
  const files = [color, color, mapped].map((file) => path.normalize(file));
  const expected = ["size/index.js,color/own.js,fs", ...files].join();
  assert.ok(html.includes(`<body>${expected}</body>`), html);
});

const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
/** Whether Node itself runs the hooks for `require.resolve`, so that their answer comes first. */
const nodeRunsHooks = major > 24 || (major === 24 && minor >= 15);

test("`require.resolve` on a Vite base finds the source of a build that the base does not have", async (context) => {
  const fixture = await baseFixture(context);
  const build = path.join(fixture.head, "packages/color/dist/late.js");
  await write(build, "");
  await fixture.write("packages/color/src/late.js", "");
  await write(
    path.join(fixture.modules, "installed/index.js"),
    'module.exports = require.resolve("color/dist/late.js");',
  );
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
const file = createRequire(import.meta.url).resolve("color/dist/late.js", { paths: [import.meta.dirname] });
export default { define: { FILE: JSON.stringify(file) } };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      '[installed, FILE].join("|")',
      'import installed from "installed";',
    ),
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  const source = path.join(fixture.root, "packages/color/src/late.js");
  // Where Node answers first, an installed package keeps the path of the working tree.
  const expected = [nodeRunsHooks ? source : build, source].join("|");
  assert.ok(html.includes(`<body>${expected}</body>`), html);
});

test("a file that a Vite config of a base resolves and removes is an input only where Node runs the hooks", async (context) => {
  const fixture = await baseFixture(context);
  await fixture.write(
    "vite.config.mjs",
    `import fs from "node:fs";
import { createRequire } from "node:module";
fs.writeFileSync("made.json", "{}");
createRequire(import.meta.url).resolve(fs.realpathSync("made.json"));
fs.rmSync("made.json");
export default {};`,
  );
  await fixture.write("src/review.mockup.ts", reviewPage('"base"'));
  if (nodeRunsHooks)
    return assert.rejects(fixture.compile(), /changed during .* at made\.json/);
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>base<\/body>/);
});

// The hooks do not know the options of the caller, so only an answer of Node follows them.
if (!nodeRunsHooks)
  test("`require.resolve` on a Vite base keeps an answer of Node to the options of the caller", async (context) => {
    const preload = path.join(await nativeRoot(context), "preload.cjs");
    // A resolver of the project with its own option, which must not get a found file again.
    await write(
      preload,
      `const Module = require("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = (request, parent, main, options) => {
  if (/shade.index/.test(request)) throw new Error("asked again");
  return options?.file ?? native.call(Module, request, parent, main, options);
};`,
    );
    const fixture = await baseFixture(context, {
      ...process.env,
      NODE_OPTIONS: `--require=${preload}`,
    });
    // Another package with the same name, which only `paths` finds.
    const other = path.join(fixture.modules, "other");
    await link(
      path.join(fixture.head, "packages/shade"),
      path.join(other, "node_modules/color"),
    );
    for (const root of [fixture.head, fixture.root])
      await write(path.join(root, "packages/shade/index.js"), "");
    await fixture.write(
      "vite.config.mjs",
      `import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const files = [
  require.resolve("color", { paths: [${JSON.stringify(other)}] }),
  require.resolve("color", { file: ${JSON.stringify(path.join(fixture.modules, "size/index.js"))} }),
];
try { files.push(require.resolve("size", { paths: ["/no-folder"] })); } catch (error) { files.push(error.code); }
export default { define: { FILES: JSON.stringify(files) } };`,
    );
    await fixture.write("src/review.mockup.ts", reviewPage('FILES.join("|")'));
    const { html } = await fixture.render(await fixture.compile());
    await fixture.sidecar.call("shutdown");
    const expected = [
      path.join(fixture.root, "packages/shade/index.js"),
      path.join(fixture.modules, "size/index.js"),
      "MODULE_NOT_FOUND",
    ].join("|");
    assert.ok(html.includes(`<body>${expected}</body>`), html);
  });

test("a hook of the project that refuses a request does not fail the start of a Vite base", async (context) => {
  const preload = path.join(await nativeRoot(context), "preload.mjs");
  await write(
    preload,
    `import { registerHooks } from "node:module";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
registerHooks({
  resolve(name, context, next) {
    if (isAbsolute(name) && context.parentURL === pathToFileURL(name).href) throw new Error("refused");
    return next(name, context);
  },
});`,
  );
  const fixture = await baseFixture(context, {
    ...process.env,
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  });
  await fixture.write("src/review.mockup.ts", reviewPage('"base"'));
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>base<\/body>/);
});
