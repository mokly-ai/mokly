import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";
import { link } from "./helpers/native_resolution.js";

const head = `import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";
const require = createRequire(import.meta.url);
const at = (name) => path.join(import.meta.dirname, name);
const other = (code) => execFileSync(process.execPath, ["-e", code], { cwd: import.meta.dirname });
`;

/** Compile with a new worker, and give the digest and the inputs of the setup. */
async function setup(fixture: ReviewFixture) {
  await fixture.replaceWorker();
  const { compiled, ...bundle } = await fixture.compile();
  const { html } = await fixture.render({ compiled, ...bundle });
  assert.ok(compiled.vite);
  return {
    digest: compiled.vite.setupDigest,
    inputs: Object.keys(compiled.metadataInputs),
    html,
  };
}

test("a Vite config loads the modules that it makes and removes, and their text decides the setup digest", async (context) => {
  const sides = [
    await reviewFixture(context),
    await reviewFixture(context, "base"),
  ] as const;
  for (const { write } of sides) {
    await write("src/review.mockup.ts", reviewPage("__COPY__"));
    await write("copy.txt", "first");
    await write("tools/kept.txt", "");
    await write(
      "vite.config.mjs",
      `${head}
const name = "tools/made-" + process.hrtime.bigint() + ".mjs";
const map = Buffer.from(JSON.stringify({ version: 3, sources: ["copy.txt"], mappings: "" })).toString("base64");
fs.writeFileSync(at(name), [
  "const folder = " + JSON.stringify(import.meta.dirname) + ";",
  "const file = " + JSON.stringify(path.basename(name)) + ";",
  "export const copy = " + JSON.stringify(fs.readFileSync(at("copy.txt"), "utf8")) + ";",
  "//# sourceMappingURL=data:application/json;base64," + map,
].join("\\n"));
const { copy } = await import(pathToFileURL(at(name)).href);
fs.unlink(at(name), () => {});
const folder = fs.mkdtempSync(at("made-"));
fs.writeFileSync(path.join(folder, "package.json"), '{ "type": "commonjs" }');
fs.writeFileSync(path.join(folder, "index.js"), 'module.exports = " copy";');
const suffix = require(path.join(folder, "index.js"));
fs.rmSync(path.join(folder, "index.js/none"), { recursive: true, force: true });
await fs.promises.rm(folder, { recursive: true });
export default { define: { __COPY__: JSON.stringify(copy + suffix) } };`,
    );
  }
  const first = await setup(sides[0]);
  assert.match(first.html, /<body>first copy<\/body>/u);
  assert.ok(first.inputs.includes("copy.txt"));
  assert.ok(!first.inputs.some((name) => name.includes("made-")));
  assert.equal((await setup(sides[1])).digest, first.digest);
  await sides[1].write("copy.txt", "second");
  assert.notEqual((await setup(sides[1])).digest, first.digest);
  for (const { sidecar } of sides) await sidecar.call("shutdown");
});

test("an input of the setup is the source of a config that Vite compiles into node_modules", async (context) => {
  const fixture = await reviewFixture(context);
  const modules = path.join(fixture.root, "node_modules");
  await fs.unlink(modules);
  for (const name of ["vite", "react", "react-dom"])
    await link(path.resolve("node_modules", name), path.join(modules, name));
  await fixture.write("package.json", '{ "type": "module" }');
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write(
    "vite.config.mjs",
    `import { loadConfigFromFile } from "vite";
const { config } = await loadConfigFromFile({ command: "serve", mode: "development" }, "tools/copy.ts");
export default { define: { __COPY__: JSON.stringify(config.copy) } };`,
  );
  const digests = [];
  for (const copy of ["first", "second"]) {
    await fixture.write(
      "tools/copy.ts",
      `export default { copy: "${copy}" as string };`,
    );
    const { html, inputs, digest } = await setup(fixture);
    assert.match(html, new RegExp(`<body>${copy}</body>`, "u"));
    assert.ok(inputs.includes("tools/copy.ts"));
    digests.push(digest);
  }
  assert.notEqual(digests[0], digests[1]);
  await fixture.sidecar.call("shutdown");
});

test("a Vite config fails when another process saves or deletes a module that the config made", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  const save = "fs.writeFileSync('made.cjs', 'module.exports = 2;')";
  for (const [code, own] of [
    [save, ""],
    ["fs.rmSync('made.cjs')", ""],
    [save, 'fs.rmSync(at("made.cjs"));'],
    ["fs.rmSync('made.cjs')", 'fs.rmSync(at("made.cjs"), { force: true });'],
  ] as const) {
    await fixture.write(
      "vite.config.mjs",
      `${head}
fs.writeFileSync(at("made.cjs"), "module.exports = 1;");
require("./made.cjs");
other(${JSON.stringify(code)});
${own}
export default {};`,
    );
    await fixture.replaceWorker();
    await assert.rejects(
      fixture.compile(),
      /Vite setup changed during compilation at made\.cjs/u,
      code + own,
    );
  }
});

test("a Vite config that loads two texts of one made module must remove it, and their order moves the setup digest", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  const config = (end: string) =>
    fixture.write(
      "vite.config.mjs",
      `${head}
const copies = [];
for (const text of fs.readFileSync(at("texts.txt"), "utf8").split(",")) {
  fs.writeFileSync(at("made.mjs"), "export const copy = " + JSON.stringify(text) + ";");
  const { copy } = await import(pathToFileURL(at("made.mjs")).href + "?" + text);
  copies.push(copy);
}
${end}
export default { define: { __COPY__: JSON.stringify(copies.join()) } };`,
    );
  const digests = [];
  for (const texts of ["red,blue,red", "red,red,blue"]) {
    await fixture.write("texts.txt", texts);
    await config('fs.rmSync(at("made.mjs"));');
    const { html, digest } = await setup(fixture);
    assert.ok(html.includes(`<body>${texts}</body>`));
    digests.push(digest);
  }
  assert.notEqual(digests[0], digests[1]);
  await config("");
  await fixture.replaceWorker();
  await assert.rejects(
    fixture.compile(),
    /Vite setup changed during compilation at made\.mjs/u,
  );
});

test("a compiled module that a PostCSS config removes moves the setup digest, and another text does not", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  const digest = async (text: string) => {
    await fixture.write(
      "postcss.config.mjs",
      `${head}
fs.writeFileSync(at("made.cjs"), fs.readFileSync(at("made.txt"), "utf8"));
require("./made.cjs");
fs.rmSync(at("made.cjs"));
export default { plugins: [] };`,
    );
    await fixture.write("made.txt", text);
    return (await setup(fixture)).digest;
  };
  const map = "\n//# sourceMappingURL=data:application/json;base64,e30=";
  const plain = await digest("module.exports = 1;");
  assert.equal(await digest("module.exports = 2;"), plain);
  const compiled = await digest(`module.exports = 1;${map}`);
  assert.notEqual(await digest(`module.exports = 2;${map}`), compiled);
  await fixture.sidecar.call("shutdown");
});
