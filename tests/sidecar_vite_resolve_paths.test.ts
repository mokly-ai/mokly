import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

import { baseFixture } from "./fixtures/vite_base_packages.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";

/** Calls from a module in `ROOT`, and the name that the selected module exports. */
const calls: [call: string, selected: string][] = [
  ['("size")', "size"],
  ['("size", {})', "size"],
  ['("size", { paths: undefined })', "size"],
  ['("size", { paths: ["/no-folder"] })', "MODULE_NOT_FOUND"],
  ['("size", { paths: [] })', "MODULE_NOT_FOUND"],
  ['("size", { paths: [ROOT] })', "size"],
  ['("size", { paths: [ROOT + "/tools"] })', "inner size"],
  ['("size", { paths: ["/no-folder", ROOT + "/tools"] })', "inner size"],
  ['("size", { paths: [ROOT + "/tools", INSTALLED] })', "inner size"],
  ['("size", { paths: [INSTALLED, ROOT + "/tools"] })', "own size"],
  ['("size", { paths: [ROOT, 5] })', "ERR_INVALID_ARG_TYPE"],
  ['("color")', "SIDE color"],
  ['("color", { paths: [ROOT] })', "SIDE color"],
  ['("color", { paths: [ROOT + "/tools"] })', "SIDE shade"],
  ['("color", { paths: [] })', "MODULE_NOT_FOUND"],
  ['("size", { paths: [ROOT + "/own"] })', "SIDE size"],
  ['("./side.js", { paths: [ROOT + "/packages/shade"] })', "SIDE side"],
  ['("./head.js", { paths: [ROOT + "/packages/shade"] })', "HEAD"],
  ['("#choice", { paths: [] })', "size"],
  ['("app/side", { paths: [] })', "SIDE side"],
];

const script = `(({ require, ROOT }) => {
  const INSTALLED = require("node:path").dirname(require.resolve("installed"));
  const selected = (...args) => {
    try { return require(require.resolve(...args)).name; } catch (error) { return error.code; }
  };
  return [${calls.map(([call]) => `selected${call}`).join(", ")}];
})`;

/** The installation of the working tree, and the packages of both sides. */
async function packages(
  fixture: ReviewFixture,
  head: string,
  sides: Record<string, string>,
) {
  const modules = path.join(head, "node_modules");
  const named = (name: string) => `exports.name = ${JSON.stringify(name)};`;
  await write(path.join(modules, "size/index.js"), named("size"));
  await write(
    path.join(head, "tools/node_modules/size/index.js"),
    named("inner size"),
  );
  await write(path.join(modules, "installed/index.js"), "");
  await write(
    path.join(modules, "installed/node_modules/size/index.js"),
    named("own size"),
  );
  await link(
    path.join(head, "packages/shade"),
    path.join(head, "tools/node_modules/color"),
  );
  await write(path.join(head, "packages/shade/head.js"), named("head"));
  for (const [side, root] of Object.entries(sides)) {
    for (const name of ["color", "shade"])
      await write(
        path.join(root, `packages/${name}/index.js`),
        named(`${side} ${name}`),
      );
    await write(
      path.join(root, "packages/shade/side.js"),
      named(`${side} side`),
    );
    await write(
      path.join(root, "own/node_modules/size/index.js"),
      named(`${side} size`),
    );
    // The manifest of a working tree beside a base names another file for the package itself.
    const own = side === "head" && sides.base ? "index" : "side";
    await write(
      path.join(root, "package.json"),
      JSON.stringify({
        name: "app",
        imports: { "#choice": "size" },
        exports: { "./side": `./packages/shade/${own}.js` },
      }),
    );
  }
  await fixture.write("src/review.css", "body { --late: x; }");
}

/** Each caller that makes the calls: the config, a module of it, and a PostCSS plugin. */
async function callers(fixture: ReviewFixture): Promise<void> {
  await fixture.write(
    "caller.cjs",
    `module.exports = ${script}({ require, ROOT: __dirname });`,
  );
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const own = ${script}({ require, ROOT: import.meta.dirname });
export default { define: { CALLS: JSON.stringify([own, require("./caller.cjs")]) } };`,
  );
  await fixture.write(
    "postcss.config.cjs",
    `module.exports = { plugins: [{ postcssPlugin: "late", Declaration(node) {
  if (node.value !== "x") return;
  node.value = JSON.stringify(encodeURIComponent(JSON.stringify(${script}({ require, ROOT: __dirname }))));
} }] };`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      'encodeURIComponent(JSON.stringify(CALLS)) + "|" + /"(.*)"/.exec(css)[1] + "|"',
      'import css from "./review.css?inline";',
    ),
  );
}

async function answers(
  fixture: ReviewFixture,
): Promise<Record<string, unknown>[]> {
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  const [setup = "", late = ""] = html.split("<body>")[1]!.split("|");
  const lists = [
    ...(JSON.parse(decodeURIComponent(setup)) as string[][]),
    JSON.parse(decodeURIComponent(late)) as string[],
  ];
  return lists.map((list) =>
    Object.fromEntries(calls.map(([call], index) => [call, list[index]])),
  );
}

function expected(side: string): Record<string, unknown>[] {
  const head = side === "head" ? "head" : "MODULE_NOT_FOUND";
  const list = Object.fromEntries(
    calls.map(([call, name]) => [
      call,
      name.replace("SIDE", side).replace("HEAD", head),
    ]),
  );
  return [list, list, list];
}

test("`require.resolve` in a Vite setup searches the `paths` of the caller", async (context) => {
  const fixture = await reviewFixture(context);
  const modules = path.join(fixture.root, "node_modules");
  await ownModules(modules);
  await link(
    path.join(fixture.root, "packages/color"),
    path.join(modules, "color"),
  );
  await packages(fixture, fixture.root, { head: fixture.root });
  await callers(fixture);
  assert.deepEqual(await answers(fixture), expected("head"));
});

test("`require.resolve` on a Vite base searches the `paths` of the caller", async (context) => {
  const fixture = await baseFixture(context);
  await packages(fixture, fixture.head, {
    head: fixture.head,
    base: fixture.root,
  });
  await callers(fixture);
  assert.deepEqual(await answers(fixture), expected("base"));
});

/** Replace the link to the installation of this repository with a folder of its own. */
async function ownModules(modules: string): Promise<void> {
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
}

test("`require.resolve` of an installed package on a Vite base searches the working directory", async (context) => {
  const fixture = await baseFixture(context);
  await packages(fixture, fixture.head, {
    head: fixture.head,
    base: fixture.root,
  });
  await write(
    path.join(fixture.modules, "installed/index.js"),
    `const selected = (name, folder) => require(require.resolve(name, { paths: [folder] })).name;
module.exports = [selected("size", "."), selected("size", "tools"), selected("color", "tools"), selected("size", __dirname)];`,
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage('installed.join("|")', 'import installed from "installed";'),
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  assert.match(html, /<body>size[|]inner size[|]base shade[|]own size<\/body>/);
});

test("a hook of the project that searches another folder does not replace a package of a Vite base", async (context) => {
  const own = await nativeRoot(context);
  const preload = path.join(own, "preload.mjs");
  await write(
    preload,
    `import fs from "node:fs";
import { createRequire, registerHooks } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
registerHooks({
  resolve(name, context, next) {
    try { return next(name, context); } catch (error) {
      if (name !== "color") throw error;
      const folder = fs.readFileSync(path.join(import.meta.dirname, "folder.txt"), "utf8");
      const file = require.resolve(name, { paths: [folder] });
      return { url: pathToFileURL(file).href, shortCircuit: true };
    }
  },
});`,
  );
  const fixture = await baseFixture(context, {
    ...process.env,
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  });
  await packages(fixture, fixture.head, {
    head: fixture.head,
    base: fixture.root,
  });
  const installed = path.join(fixture.modules, "installed");
  await write(path.join(own, "folder.txt"), installed);
  await write(
    path.join(installed, "node_modules/color/index.js"),
    'exports.name = "own color";',
  );
  await callers(fixture);
  const color = (await answers(fixture)).map((list) => list['("color")']);
  assert.deepEqual(color, ["base color", "base color", "base color"]);
});

test("a Vite base finds a package when a resolver of the project drops the `paths`", async (context) => {
  const preload = path.join(await nativeRoot(context), "preload.cjs");
  await write(
    preload,
    `const Module = require("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = function (request, parent, isMain) {
  return native.call(this, request, parent, isMain);
};`,
  );
  const fixture = await baseFixture(context, {
    ...process.env,
    // With `--require`, Node keeps the manifest that the fixture has before its files exist.
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  });
  await packages(fixture, fixture.head, {
    head: fixture.head,
    base: fixture.root,
  });
  await callers(fixture);
  // Each call then searches from its caller, as in `vite build`.
  const selected: Record<string, string> = {
    color: "base color",
    size: "size",
    "#choice": "size",
    "app/side": "base side",
    "./side.js": "MODULE_NOT_FOUND",
    "./head.js": "MODULE_NOT_FOUND",
  };
  const list = Object.fromEntries(
    calls.map(([call]) => [call, selected[call.split('"')[1]!]]),
  );
  assert.deepEqual(await answers(fixture), [list, list, list]);
});
