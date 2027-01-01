import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../packages/mokly/src/generated/sidecar/ExpectedWrites.js";

import { baseFixture } from "./fixtures/vite_base_packages.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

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

test("a link that a Vite setup finds is an input, also when its new target has the same text", async (context) => {
  const site = await setup(
    context,
    'const value = resolve("./data.json").split(/[\\\\/]/).at(-2);',
  );
  const point = async (folder: string) => {
    await site.write(`${folder}/data.json`, "{}");
    await fs.rm(path.join(site.root, "data.json"), { force: true });
    await link(
      path.join(site.root, folder, "data.json"),
      path.join(site.root, "data.json"),
      "file",
    );
  };
  await point("first");
  assert.equal(await site.body(await site.bundle()), "first");
  await site.bundle();
  await point("second");
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  assert.equal(await site.body(await site.bundle()), "second");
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

test("a Vite setup can write, or remove again, a file that it finds", async (context) => {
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
  const digests: (string | undefined)[] = [];
  const load = async (changed: string[], files: string[] = []) => {
    const result = await site.bundle({ files });
    const { metadataInputs, vite } = result.compiled;
    assert.ok(!("removed.json" in metadataInputs));
    assert.deepEqual(Object.keys(vite?.changedLayouts ?? {}).sort(), changed);
    digests.push(vite?.setupDigest);
    return site.body(result);
  };
  // The core expects no write yet. Each one can be a save of the author during the load.
  const changed = ["stamped.json", "tried.json"];
  assert.equal(await load(changed), "kept");
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  assert.equal(await load(["stamped.json"], changed), "kept");
  await site.write("src/review.mockup.ts", reviewPage('VALUE + " page"'));
  assert.equal(await site.body(await site.bundle()), "kept page");
  // A later save counts, also for a file that somebody wrote during the load.
  await site.write("written.json", '"author"');
  await assert.rejects(site.bundle(), { code: "fresh-worker-required" });
  await site.replaceWorker();
  assert.equal(await load(["stamped.json"], changed), "kept page");
  // Each load after the first one starts with the same names, and writes other texts.
  assert.equal(digests[1], digests[2]);
  // A failed request names each write, so the core does not start the same failure again.
  await site.write("src/review.mockup.ts", "const = 1;");
  await site.replaceWorker();
  const failure = await site.bundle({ files: changed }).catch((error) => error);
  assert.deepEqual(Object.keys(failure.changedLayouts).sort(), [
    "stamped.json",
    "written.json",
  ]);
  await site.end();
});

test("a Vite setup cannot write a file that it loaded, also one that it found first", async (context) => {
  const site = await setup(
    context,
    `const require = createRequire(import.meta.url);
const value = require(resolve("./made.json"));
fs.writeFileSync(file("made.json"), '"written"');`,
  );
  await site.write("made.json", '"before"');
  await assert.rejects(site.bundle(), /changed during .*made\.json/);
  await site.end();
});

test("a plugin can write a file that its Vite setup found", async (context) => {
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
