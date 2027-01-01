import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { pathToFileURL } from "node:url";

import { baseFixture } from "./fixtures/vite_base_packages.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";
import { nativeRoot, write } from "./helpers/native_resolution.js";

/**
 * The environment of a project whose resolver answers with names that are no files. Only a
 * caller outside the base sources gets `installed`, like a package of the installation.
 */
async function resolverEnv(context: TestContext): Promise<NodeJS.ProcessEnv> {
  const preload = path.join(await nativeRoot(context), "preload.cjs");
  await write(
    preload,
    `const Module = require("node:module");
const native = Module._resolveFilename;
const names = { builtin: "fs", virtual: "virtual:tool", installed: "fs" };
Module._resolveFilename = function (request, parent, ...rest) {
  return Object.hasOwn(names, request) &&
    (request !== "installed" || !parent.filename.includes("extraction"))
    ? names[request]
    : native.call(this, request, parent, ...rest);
};
Module._cache["virtual:tool"] = Object.assign(new Module("virtual:tool"), {
  exports: { name: "tool" },
  loaded: true,
});`,
  );
  return {
    ...process.env,
    NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
  };
}

/** What a caller gets for each name. `builtin` and `installed` give the same module. */
const answers = `[
  require.resolve("builtin"),
  require("builtin") === require("node:fs"),
  require.resolve("virtual"),
  require("virtual").name,
]`;
const expected = "fs,true,virtual:tool,tool";

async function renderAnswers(fixture: ReviewFixture): Promise<string> {
  await fixture.write(
    "vite.config.mjs",
    `import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
export default { define: { ANSWERS: JSON.stringify(${answers}) } };`,
  );
  const { html } = await fixture.render(await fixture.compile());
  await fixture.sidecar.call("shutdown");
  return /<body>(.*)<\/body>/.exec(html)![1]!;
}

test("a Vite setup gets the names without a file that a resolver of the project gives", async (context) => {
  const fixture = await reviewFixture(
    context,
    "head",
    "vite",
    await resolverEnv(context),
  );
  await fixture.write("src/review.mockup.ts", reviewPage("ANSWERS.join()"));
  assert.equal(await renderAnswers(fixture), expected);
});

test("a Vite base gets the names without a file that a resolver of the project gives", async (context) => {
  const fixture = await baseFixture(context, await resolverEnv(context));
  await fixture.write(
    "packages/color/index.js",
    `module.exports = [...${answers}, require("installed") === require("node:fs")];`,
  );
  await write(
    path.join(fixture.modules, "late/index.js"),
    'module.exports = require("color");',
  );
  await fixture.write(
    "src/review.mockup.ts",
    reviewPage("[...ANSWERS, ...late].join()", 'import late from "late";'),
  );
  assert.equal(await renderAnswers(fixture), `${expected},${expected},true`);
});
