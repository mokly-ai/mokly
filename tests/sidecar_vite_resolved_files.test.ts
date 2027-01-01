import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../packages/mokly/src/generated/sidecar/ExpectedWrites.js";

import { baseFixture } from "./fixtures/vite_base_packages.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { write } from "./helpers/native_resolution.js";

const [major = 0, minor = 0] = process.versions.node.split(".").map(Number);
/** Whether Node itself runs the hooks for `require.resolve`. Then each found file is strict. */
const nodeRunsHooks = major > 24 || (major === 24 && minor >= 15);

const sha256 = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/** A page that shows `VALUE`, which the config sets to the last value of `script`. */
async function setup(context: TestContext, script: string, plugin = "{}") {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("VALUE"));
  await fixture.write(
    "vite.config.mjs",
    `import fs from "node:fs";
import { createRequire } from "node:module";
const { resolve } = createRequire(import.meta.url);
const file = (name) => new URL(name, import.meta.url);
${script}
export default { define: { VALUE: JSON.stringify(value) }, plugins: [{ name: "writer", ...${plugin} }] };`,
  );
  const bundle = (expectedWrites: ExpectedWrites = { files: [] }) =>
    fixture.sidecar.call<BundleResult>("bundle", {
      ...fixture.params,
      expectedWrites,
    });
  const body = async (result: BundleResult) =>
    /<body>(.*)<\/body>/.exec((await fixture.render(result)).html)![1];
  const end = () => fixture.sidecar.call("shutdown");
  return { ...fixture, bundle, body, end };
}

test("a file that a Vite setup finds with `require.resolve`, and each name before it, is an input", async (context) => {
  const site = await setup(
    context,
    'const value = fs.readFileSync(resolve("./data"), "utf8");',
  );
  const edits = [
    ["data.json", "1"],
    ["data.json", "2"],
    ["data.js", "3"],
  ] as const;
  const digests = new Set<string | undefined>();
  for (const [name, text] of edits) {
    await site.write(name, text);
    if (digests.size) {
      await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
      await site.replaceWorker();
    }
    const result = await site.bundle();
    assert.equal(await site.body(result), text);
    const { metadataInputs, vite } = result.compiled;
    assert.equal(metadataInputs[name], sha256(text));
    if (name === "data.json") assert.equal(metadataInputs["data.js"], null);
    digests.add(vite?.setupDigest);
  }
  assert.equal(digests.size, edits.length);
  await site.end();
});

test("a setup that installs a resolver has the names that Node did not find as inputs", async (context) => {
  const site = await setup(
    context,
    `const Module = createRequire(import.meta.url)("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = function (...args) { return native.apply(this, args); };
let value = "none";
try { value = fs.readFileSync(resolve("./data.json"), "utf8"); } catch {}
Module._resolveFilename = native;`,
  );
  const first = await site.bundle();
  assert.equal(await site.body(first), "none");
  assert.equal(first.compiled.metadataInputs["data.json"], null);
  await site.write("data.json", "1");
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  assert.equal(await site.body(await site.bundle()), "1");
  await site.end();
});

test("a Vite setup can write, or remove again, a file that it finds, where Node runs no hook", async (context) => {
  const site = await setup(
    context,
    `const value = "kept";
fs.writeFileSync(file("written.json"), String(process.hrtime.bigint()));
resolve("./written.json");
fs.writeFileSync(file("removed.json"), "{}");
resolve("./removed.json");
fs.rmSync(file("removed.json"));
try { resolve("./tried.json"); } catch { fs.writeFileSync(file("tried.json"), "{}"); }
resolve("./tried.json");
resolve("./stamped.json");
fs.writeFileSync(file("stamped.json"), String(process.hrtime.bigint()));`,
  );
  await site.write("stamped.json", "0");
  if (nodeRunsHooks) {
    await assert.rejects(site.bundle(), /changed during|fresh worker/);
    return;
  }
  const digests: (string | undefined)[] = [];
  const load = async (files: string[] = []) => {
    const result = await site.bundle({ files });
    const { metadataInputs, vite } = result.compiled;
    assert.ok(!("removed.json" in metadataInputs));
    assert.deepEqual(Object.keys(vite?.changedLayouts ?? {}), ["stamped.json"]);
    digests.push(vite?.setupDigest);
    return site.body(result);
  };
  assert.equal(await load(), "kept");
  // The core expects no write yet. It can be a save of the author during the load.
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  assert.equal(await load(["stamped.json"]), "kept");
  await site.write("src/review.mockup.ts", reviewPage('VALUE + " page"'));
  assert.equal(await site.body(await site.bundle()), "kept page");
  // A later save counts, also for a file that somebody wrote during the load.
  await site.write("written.json", '"author"');
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  assert.equal(await load(["stamped.json"]), "kept page");
  // Each load after the first one starts with the same names, and writes other texts.
  assert.equal(digests[1], digests[2]);
  await site.end();
});

test("a plugin can write a file that its Vite setup found, where Node runs no hook", async (context) => {
  const made = "made.json";
  const site = await setup(
    context,
    `const value = "kept", made = resolve("./${made}");
let count = 0;`,
    `{ transform(_code, id) {
      if (id.includes("review.mockup")) fs.writeFileSync(made, String(++count));
    } }`,
  );
  await site.write(made, "0");
  if (nodeRunsHooks) {
    await assert.rejects(site.bundle(), /changed during .*made\.json/);
    return;
  }
  const edit = (text: string) =>
    site.write("src/review.mockup.ts", reviewPage(JSON.stringify(text)));
  const writes = { files: [made] };
  // The core expects a write after an equal request made it.
  for (const text of ["1", "2"]) {
    await edit(text);
    const result = await site.bundle(writes);
    assert.equal(await site.body(result), text);
    assert.deepEqual(result.compiled.vite?.changedLayouts, {
      [made]: sha256(await fs.readFile(path.join(site.root, made), "utf8")),
    });
  }
  await edit("3");
  await site.bundle();
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  // No rebuild follows a build, so the write changes no input.
  const { compiled } = await site.compile();
  assert.ok(
    !(made in compiled.metadataInputs) && !compiled.vite?.changedLayouts,
  );
  await site.end();
});

test("a Vite setup loads a PostCSS plugin that only a package root has", async (context) => {
  const fixture = await reviewFixture(context);
  const { root, params } = fixture;
  params.moduleResolution.packageRoots.push(path.join(root, "tools"));
  await write(
    path.join(root, "tools/node_modules/root-only/index.js"),
    `module.exports = () => ({ postcssPlugin: "root", Declaration(node) {
      if (node.value === "x") node.value = "root";
    } });
    module.exports.postcss = true;`,
  );
  await fixture.write("src/review.css", "body { color: x; }");
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("css + ERRORS", 'import css from "./review.css?inline";'),
  );
  await fixture.write(
    "postcss.config.cjs",
    'module.exports = { plugins: { "root-only": {} } };',
  );
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
const { resolve } = createRequire(import.meta.url);
const code = (...args) => { try { return resolve(...args); } catch (error) { return error.code; } };
const errors = [code("no-root"), code("root-only", { paths: [import.meta.dirname] })];
export default { define: { ERRORS: JSON.stringify(errors.join()) } };`,
  );
  const { html } = await fixture.render(await fixture.compile());
  assert.match(html, /color: root/);
  assert.match(html, /MODULE_NOT_FOUND,MODULE_NOT_FOUND/);
  await fixture.sidecar.call("shutdown");
});

test("a resolver that a Vite setup installs gets the error of Node for a package root", async (context) => {
  const site = await setup(
    context,
    `const Module = createRequire(import.meta.url)("node:module");
const native = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  try { return native.call(this, request, ...rest); } catch (error) {
    if (request === "root-only") return import.meta.filename;
    throw error;
  }
};
const value = resolve("root-only");
Module._resolveFilename = native;`,
  );
  site.params.moduleResolution.packageRoots.push(path.join(site.root, "tools"));
  await site.write("tools/node_modules/root-only/index.js", "");
  const answer = await site.body(await site.bundle());
  assert.equal(path.basename(answer!), "vite.config.mjs");
  await site.end();
});

test("the key of a Vite base holds the files that its modules find with `require.resolve`", async (context) => {
  const fixture = await baseFixture(context);
  const data = "packages/color/data.json";
  await fixture.write(data, '"base"');
  await fixture.write(
    "packages/color/index.js",
    `const fs = require("node:fs");
fs.writeFileSync(__dirname + "/removed.json", "{}");
require.resolve("./removed.json");
fs.rmSync(__dirname + "/removed.json");
module.exports = JSON.parse(fs.readFileSync(require.resolve("./data.json"), "utf8"));`,
  );
  await write(
    path.join(fixture.modules, "installed/index.js"),
    'module.exports = require("color");',
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("text", 'import text from "installed";'),
  );
  const { generation } = await fixture.compile();
  const { repositoryLoads = {} } = await fixture.sidecar.call<{
    repositoryLoads?: Record<string, Record<string, string>>;
  }>("describe", { generation, storybookEntries: {} });
  const files = Object.assign({}, ...Object.values(repositoryLoads));
  assert.equal(files[data], sha256('"base"'));
  assert.ok(!("packages/color/removed.json" in files));
  await fixture.sidecar.call("shutdown");
});

test("a render can find a FIFO, and a file that it then removes, with `require.resolve`", async (context) => {
  const fixture = await reviewFixture(context);
  if (process.platform !== "win32")
    execFileSync("mkfifo", [path.join(fixture.root, "pipe")]);
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage(
      "text()",
      `import fs from "node:fs";
import { createRequire } from "node:module";
const { resolve } = createRequire(import.meta.url);
const text = () => {
  if (process.platform !== "win32") resolve("../pipe");
  const file = new URL("../removed.json", import.meta.url);
  fs.writeFileSync(file, "{}");
  resolve("../removed.json");
  fs.rmSync(file);
  return fs.readFileSync(resolve("../data.json"), "utf8");
};`,
    ),
  );
  await fixture.write("data.json", "1");
  const { html, repositoryLoads } = await fixture.render(
    await fixture.compile(),
  );
  assert.match(html, /<body>1<\/body>/);
  // The manifest decides the format of a file that Node loads.
  assert.deepEqual(Object.keys(repositoryLoads ?? {}).sort(), [
    "data.json",
    "package.json",
  ]);
  await fixture.sidecar.call("shutdown");
});
