/**
 * The module that a failure of the Vite setup names from the stack of its error:
 * the closest one of the repository, whichever loader loaded it. Mokly bundles a
 * config with its imports, Node loads a module at a computed path, and Storybook
 * loads `main.ts`. `sidecar_vite_setup_failures.test.ts` covers the other places.
 */

import assert from "node:assert/strict";
import test from "node:test";

import { configFile, folder, storySidecar } from "./fixtures/storybook_vite.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { failure } from "./helpers/failed_lookups.js";

/** A package file outside the repository, which no failure names. */
const OUTSIDE = "../outside/fail.mjs";
const FAIL = 'export const fail = () => { throw new Error("hook failed"); };';

/** The source of a generated file, which no loader reads. */
const SOURCE = "./config/fail.ts";

/** A plugin whose `configResolved` hook runs `call`. */
const plugin = (call: string) =>
  `{ name: "broken", configResolved(config) { ${call}; } }`;

/** A config that gets `loaded` from Node, through a computed path. */
const config = (plugins: string, imports = "") =>
  `${imports}
   const source = "./config/native.mjs";
   const loaded = await import(source);
   export default { plugins: [${plugins}] };`;

const optional = (setup: string, imports = "") =>
  `import { defineMoklyVite } from "@mokly/mokly/vite";
   ${imports}
   export default defineMoklyVite(${setup});`;

/** Generated code whose inline source map names `source`. */
const generated = (source: string) => {
  const map = { version: 3, sources: [source], names: [], mappings: "AAAA" };
  const data = Buffer.from(JSON.stringify(map)).toString("base64");
  return `${FAIL}\n//# sourceMappingURL=data:application/json;base64,${data}`;
};

/** Each broken setup, with the start of its failure. */
const cases: readonly [string, Record<string, string>, string][] = [
  [
    "a module of Node whose hook calls a package outside the repository",
    {
      "vite.config.ts": config("loaded.broken"),
      "config/native.mjs": `import { fail } from "../${OUTSIDE}";
        export const broken = ${plugin("fail()")};`,
      [OUTSIDE]: FAIL,
    },
    "config/native.mjs: vite: hook failed (Vite ",
  ],
  [
    "a module of Node that a hook of the config calls",
    {
      "vite.config.ts": config(plugin("loaded.fail()")),
      "config/native.mjs": FAIL,
    },
    "config/native.mjs: vite: hook failed (Vite ",
  ],
  [
    "a config import that a hook of a module of Node calls",
    {
      "vite.config.ts": config(
        "loaded.broken(fail)",
        'import { fail } from "./config/fail.ts";',
      ),
      "config/fail.ts": FAIL,
      "config/native.mjs": `export const broken = (fail) => (${plugin("fail()")});`,
    },
    "config/fail.ts: vite: hook failed (Vite ",
  ],
  [
    "a CommonJS module of a CommonJS config",
    {
      "vite.config.cjs": `const source = "./config/native#1.cjs";
        module.exports = { plugins: [require(source)] };`,
      "config/native#1.cjs": `module.exports = ${plugin('throw new Error("hook failed")')};`,
    },
    "config/native#1.cjs: vite: hook failed (Vite ",
  ],
  [
    "an import of the optional file that a hook of the config calls",
    {
      "vite.config.ts": `export default { plugins: [${plugin("config.fail()")}] };`,
      [configFile]: optional(
        "async ({ app }) => ({ ...(await app()), fail })",
        'import { fail } from "./fail.ts";',
      ),
      "tools/fail.ts": FAIL,
    },
    "tools/fail.ts: vite: hook failed (Vite ",
  ],
  [
    "the source of a generated config import",
    {
      "vite.config.ts": `import { fail } from "./config/fail.mjs";
        export default { plugins: [${plugin("fail()")}] };`,
      "config/fail.mjs": generated("fail.ts"),
      [SOURCE]: FAIL,
    },
    "config/fail.ts: vite: hook failed (Vite ",
  ],
  [
    "the config whose generated import has a source on another host",
    {
      "vite.config.ts": `import { fail } from "./config/fail.mjs";
        export default { plugins: [${plugin("fail()")}] };`,
      "config/fail.mjs": generated("file://host/fail.ts"),
    },
    "vite.config.ts: vite: hook failed (Vite ",
  ],
  [
    "a config that Node loads too, not the optional file that calls it",
    {
      "vite.config.mjs": `${FAIL} export default {};`,
      [configFile]: optional(`async ({ app }) => {
        await app();
        const source = "../vite.config.mjs";
        (await import(source)).fail();
      }`),
    },
    "vite.config.mjs: vite: hook failed (Vite ",
  ],
  [
    "a config that does not load, not the optional file that loads it",
    {
      "vite.config.ts": "export default 7;",
      [configFile]: optional("async ({ app }) => ({ ...(await app()) })"),
    },
    "vite.config.ts: vite: config must export or return an object. (Vite ",
  ],
];

for (const [name, files, expected] of cases)
  test(`a failed Vite setup names ${name}`, async (context) => {
    const fixture = await reviewFixture(context);
    await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
    for (const [file, text] of Object.entries(files))
      await fixture.write(file, text);
    if (configFile in files)
      fixture.params.viteInputs = { rebuildFiles: [], config: configFile };
    const { message, lookups } = await failure(fixture.compile());
    assert.equal(message.slice(0, expected.length), expected);
    // Serve watches these files for the correction.
    for (const file of Object.keys(files).filter(
      (name) => name !== OUTSIDE && name !== SOURCE,
    ))
      assert.equal(typeof lookups[file], "string", file);
    await fixture.sidecar.call("shutdown");
  });

test("a failed Vite setup names the Storybook main file or its import whose hook threw", async (context) => {
  const main = `export default {
    framework: "@storybook/react-vite",
    viteFinal: (config) => ({
      ...config,
      plugins: [...config.plugins, ${plugin("fail()")}],
    }),
  };`;
  const cases = [
    [{ "main.ts": `${FAIL} ${main}` }, "main.ts"],
    [
      {
        "main.ts": `import { fail } from "./fail.ts"; ${main}`,
        "fail.ts": FAIL,
      },
      "fail.ts",
    ],
  ] as const;
  for (const [files, named] of cases) {
    const { compile, worker } = await storySidecar(
      context,
      Object.fromEntries(
        Object.entries(files).map(([file, text]) => [
          `${folder}/${file}`,
          text,
        ]),
      ),
    );
    const { message, lookups } = await failure(compile());
    const expected = `${folder}/${named}: vite: hook failed (Vite `;
    assert.equal(message.slice(0, expected.length), expected);
    assert.equal(typeof lookups[`${folder}/${named}`], "string");
    await worker.sidecar.call("shutdown");
  }
});
