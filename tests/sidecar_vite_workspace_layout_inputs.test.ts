import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { entry, pkg } from "./fixtures/vite_workspace.js";
import {
  built,
  folders,
  layoutWorker,
  registry,
  selected,
  shared,
} from "./fixtures/vite_workspace_layout.js";

const inputs = ({ compiled }: BundleResult) => compiled.metadataInputs;

for (const [side, name, base, files, links, reported] of [
  [
    "head",
    "an installed configuration",
    "@acme/layout",
    { [`${shared}/tsconfig.json`]: folders("other") },
    {},
    1,
  ],
  [
    "base",
    "an installed configuration",
    "@acme/layout",
    { [`${shared}/tsconfig.json`]: folders("other") },
    {},
    1,
  ],
  [
    "head",
    "a configuration package outside the allowed roots",
    "@acme/layout",
    { "../out/tsconfig.json": folders("other") },
    { [shared]: "../out" },
    0,
  ],
  [
    "head",
    "a local folder outside the allowed roots",
    "./config/tsconfig.json",
    { "../out/tsconfig.json": folders("other") },
    { [`${pkg}/config`]: "../out" },
    0,
  ],
] as const)
  test(`a ${side} Vite worker stays, and reports the same inputs as a new worker, with ${name} that gives no layout`, async (context) => {
    const { worker, bundle, editImporter } = await layoutWorker(
      context,
      side,
      base,
      files,
      links,
    );
    await bundle();
    await editImporter();
    const reused = inputs(await bundle());
    await worker.replaceWorker();
    assert.deepEqual(reused, inputs(await bundle()));
    assert.equal(
      Object.entries(reused).filter(
        ([file, digest]) =>
          digest !== null && /(?:layout|config)\/tsconfig\.json$/.test(file),
      ).length,
      reported,
    );
    await worker.sidecar.call("shutdown");
  });

test("a Vite bundle does not report a layout file that only an earlier bundle used", async (context) => {
  const other = "src/other.mockup.ts";
  const { worker, bundle } = await layoutWorker(
    context,
    "head",
    "./layout.json",
    {
      [`${pkg}/layout.json`]: folders("other"),
      [entry]: `export { value } from "./kept";
        export { default as layout } from "../${pkg}/layout.json";`,
      [other]: "export const value = 0;",
    },
  );
  assert.ok(`${pkg}/layout.json` in inputs(await bundle()));
  const reused = inputs(await bundle(other));
  await worker.replaceWorker();
  assert.deepEqual(reused, inputs(await bundle(other)));
  await worker.sidecar.call("shutdown");
});

test(
  "a Yarn PnP file that Vite cannot read decides the layout and is no input",
  { skip: process.platform === "win32" || process.getuid?.() === 0 },
  async (context) => {
    const { head, worker, bundle } = await layoutWorker(
      context,
      "head",
      "@acme/layout",
      { [`${shared}/tsconfig.json`]: folders("compiled"), [registry]: "" },
    );
    await fs.chmod(path.join(head, registry), 0);
    const result = await bundle();
    assert.deepEqual(selected(result), [built]);
    assert.ok(!(registry in inputs(result)));
    await bundle();
    await worker.sidecar.call("shutdown");
  },
);
