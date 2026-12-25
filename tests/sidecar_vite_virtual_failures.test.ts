import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import { testedViteRange } from "../packages/mokly/src/sidecar/load-storybook-main.js";

import { viteTestVersion } from "./fixtures/vite/support.js";
import { reviewFixture } from "./fixtures/vite_review.js";

/** Serves `modules` by virtual id through a setup plugin with `hooks`. */
async function virtualFixture(
  context: TestContext,
  entry: string,
  modules: Record<string, string>,
  hooks = "",
) {
  const fixture = await reviewFixture(context);
  await fixture.write(
    "vite.config.ts",
    `const modules = ${JSON.stringify(modules)};
    const fail = (id) => { throw new Error("cannot read " + id + " from \\0mokly-entry"); };
    export default { plugins: [{
      name: "icons",
      resolveId: (id) => (id.startsWith("virtual:") ? "\\0" + id : undefined),
      load: (id) => (id.startsWith("\\0virtual:") ? modules[id.slice(1)] : undefined),
      ${hooks}
    }] };`,
  );
  await fixture.write("src/icons.ts", entry);
  await fixture.write("src/broken.ts", "export {};");
  await fixture.write(
    "src/review.mockup.ts",
    'import "./icons.js"; export const first = true;',
  );
  return fixture;
}

for (const [scenario, entry, hooks, plugin] of [
  [
    "a transform failure",
    'import "virtual:set?light"; import "virtual:set";',
    'transform: (code, id) => (id === "\\0virtual:broken" ? fail(id) : undefined),',
    "icons",
  ],
  [
    "a load failure",
    'import "virtual:broken";',
    'load: (id) => (id === "\\0virtual:broken" ? fail(id) : modules[id.slice(1)]),',
    "vite",
  ],
  [
    "a failure of a virtual module that a transform loads",
    "export {};",
    `async transform(code, id) {
      if (id.endsWith("icons.ts")) await this.load({ id: "\\0virtual:broken" });
      if (id === "\\0virtual:broken") fail(id);
    },`,
    "icons",
  ],
] as const)
  test(`${scenario} names the plugin and the file that reaches the virtual module`, async (context) => {
    const fixture = await virtualFixture(
      context,
      entry,
      {
        "virtual:set?light": "",
        "virtual:set": 'import "virtual:broken";',
        "virtual:broken": "",
      },
      hooks,
    );
    await assert.rejects(fixture.compile(), {
      code: "bundle-failed",
      message: `virtual module imported by src/icons.ts: ${plugin}: cannot read virtual module from entry module (Vite ${viteTestVersion("vite")}; tested range ${testedViteRange})`,
    });
    await fixture.sidecar.call("shutdown");
  });

for (const [scenario, entry, hooks, failure] of [
  [
    "a load failure of a file names the file",
    'import "./broken.js";',
    'load: (id) => (id.endsWith("broken.ts") ? fail(id) : undefined),',
    "src/broken.ts: vite: cannot read src/broken.ts from entry module",
  ],
  [
    "a load failure of a file that a virtual module imports names the file",
    'import "virtual:set";',
    `load(id) {
      if (id.endsWith("broken.ts")) fail(id);
      if (id === "\\0virtual:set")
        return "import " + JSON.stringify(import.meta.dirname.replaceAll("\\\\", "/") + "/src/broken.ts");
    },`,
    "src/broken.ts: vite: cannot read src/broken.ts from entry module",
  ],
  [
    "a relative import of a missing file names its importer",
    'import "./missing.js";',
    "",
    "src/icons.ts: vite: Failed to load url ./missing.js (resolved id: ./missing.js) in src/icons.ts. Does the file exist?",
  ],
  [
    "a root-relative import of a missing file names its importer",
    'import "/missing.js";',
    "",
    "src/icons.ts: vite: ENOENT: no such file or directory, realpath 'missing.js'",
  ],
] as const)
  test(scenario, async (context) => {
    const fixture = await virtualFixture(context, entry, {}, hooks);
    await assert.rejects(fixture.compile(), {
      code: "bundle-failed",
      message: `${failure} (Vite ${viteTestVersion("vite")}; tested range ${testedViteRange})`,
    });
    await fixture.sidecar.call("shutdown");
  });

test("a failure below one of two query variants names no file that imports the other", async (context) => {
  const fixture = await virtualFixture(
    context,
    'import "virtual:set?light"; import "./dark.js";',
    {
      "virtual:set?light": "",
      "virtual:set?dark": 'import "virtual:broken";',
      "virtual:broken": "",
    },
    'transform: (code, id) => (id === "\\0virtual:broken" ? fail(id) : undefined),',
  );
  await fixture.write("src/dark.ts", 'import "virtual:set?dark";');
  await assert.rejects(fixture.compile(), {
    code: "bundle-failed",
    message: `virtual module: icons: cannot read virtual module from entry module (Vite ${viteTestVersion("vite")}; tested range ${testedViteRange})`,
  });
  await fixture.sidecar.call("shutdown");
});

test("an evaluation failure of a virtual module names the file at the end of the import chain", async (context) => {
  const fixture = await virtualFixture(context, 'import "virtual:set";', {
    "virtual:set": 'import "virtual:throwing";',
    "virtual:throwing": 'throw new Error("document is not defined");',
  });
  const { generation } = await fixture.compile();
  await assert.rejects(fixture.sidecar.call("describe", { generation }), {
    code: "bundle-failed",
    message: "virtual module imported by src/icons.ts: document is not defined",
  });
  await fixture.sidecar.call("shutdown");
});

test("a replay without the fetch of a virtual module's import names the file that imports the module", async (context) => {
  const fixture = await virtualFixture(context, 'import "virtual:set";', {
    "virtual:set": 'import "virtual:glyph";',
    "virtual:glyph": "export {};",
  });
  const bundle = await fixture.compile();
  const vite = bundle.compiled.vite!;
  const generation = "without-glyph";
  await fixture.sidecar.call("restoreGeneration", {
    ...bundle,
    generation,
    params: fixture.params,
    compiled: {
      ...bundle.compiled,
      vite: {
        ...vite,
        modules: vite.modules.filter(({ url }) => !url.includes("glyph")),
      },
    },
  });
  await assert.rejects(fixture.sidecar.call("describe", { generation }), {
    code: "bundle-failed",
    message:
      "virtual module imported by src/icons.ts: Vite recipe has no recorded module fetch",
  });
  await fixture.sidecar.call("shutdown");
});
