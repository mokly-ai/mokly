import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { CssResult } from "../packages/mokly/src/generated/sidecar/CssResult.js";

import {
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { cssParams, startSidecar } from "./helpers/sidecar.js";

/** Install a package whose files each belong to one export condition. */
async function conditional(
  root: string,
  name: string,
  value: (file: string) => string = JSON.stringify,
) {
  const directory = path.join(root, "node_modules", name);
  await write(
    path.join(directory, "package.json"),
    JSON.stringify({
      name,
      exports: {
        custom: "./custom.js",
        module: "./module.js",
        default: "./default.js",
      },
    }),
  );
  for (const file of ["custom", "module", "default"])
    await write(
      path.join(directory, `${file}.js`),
      `module.exports = ${value(file)};`,
    );
}

async function bundled(
  context: TestContext,
  conditions: { conditions?: string[] },
) {
  const root = await nativeRoot(context);
  await conditional(root, "dual");
  await conditional(root, "@emotion/cache");
  await write(
    path.join(root, "entry.mjs"),
    'import imported from "dual"; import required from "./required.cjs"; export default [imported, required];',
  );
  await write(
    path.join(root, "required.cjs"),
    'module.exports = require("dual");',
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const result = await sidecar.call<BundleResult>(
    "bundle",
    nativeParams(root, {}, conditions),
  );
  await sidecar.call("shutdown");
  return { root, result };
}

for (const { name, conditions, selected, peer } of [
  {
    name: "omitted conditions keep esbuild's default module condition",
    conditions: {},
    selected: "module.js",
    peer: "default.js",
  },
  {
    name: "empty conditions remove esbuild's default module condition",
    conditions: { conditions: [] },
    selected: "default.js",
    peer: "default.js",
  },
  {
    name: "custom conditions replace esbuild's default module condition",
    conditions: { conditions: ["custom"] },
    selected: "custom.js",
    peer: "custom.js",
  },
])
  test(`${name}, and Node loads its peers without it`, async (context) => {
    const { root, result } = await bundled(context, conditions);
    assert.deepEqual(moduleNames(result).sort(), [
      "entry.mjs",
      `node_modules/dual/${selected}`,
      "required.cjs",
    ]);
    const scope = path.join(root, "node_modules/@emotion");
    assert.equal(
      result.compiled.peers["@emotion/cache"],
      path.join(scope, "cache", peer),
    );
    const { complete, inputs } = result.compiled.reuseEvidence;
    assert.equal(complete, true);
    assert.equal(
      inputs[path.join(scope, "server/package.json")]?.kind,
      "absent",
      "a later installation of a missing peer ends the reuse",
    );
  });

test("PostCSS plugins keep Node's own file when the conditions are omitted", async (context) => {
  const root = await nativeRoot(context);
  await conditional(
    root,
    "dual-plugin",
    (file) =>
      `Object.assign(() => ({ postcssPlugin: "dual", Once: (sheet) => { sheet.append(".${file} {}"); } }), { postcss: true })`,
  );
  await write(
    path.join(root, "imported.mjs"),
    'import plugin from "dual-plugin"; export default { plugins: [plugin] };',
  );
  await write(
    path.join(root, "record.mjs"),
    'export default { plugins: { "dual-plugin": {} } };',
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const cases: [{ conditions?: string[] }, string][] = [
    [{}, ".default {}"],
    [{ conditions: [] }, ".default {}"],
    [{ conditions: ["custom"] }, ".custom {}"],
  ];
  for (const [conditions, expected] of cases)
    for (const postcss of ["imported.mjs", "record.mjs"]) {
      const { text } = await sidecar.call<CssResult>(
        "processCss",
        cssParams({
          context: `${postcss} ${expected} ${JSON.stringify(conditions)}`,
          sourceRoot: root,
          postcss,
          moduleResolution: nativeParams(root, {}, conditions).moduleResolution,
        }),
      );
      assert.equal(text, expected, `${postcss} ${JSON.stringify(conditions)}`);
    }
  await sidecar.call("shutdown");
});
