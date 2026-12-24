import assert from "node:assert/strict";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { entry, pkg, probe, workspace } from "./fixtures/vite_workspace.js";
import { moduleNames } from "./helpers/native_resolution.js";

test("Vite resolves an unchanged workspace import again when the entry list gains and loses its build file", async (context) => {
  const fixture = await workspace(context, probe);
  await fixture.write("head", entry, 'export { value } from "local";');
  const params = fixture.params("head");
  const { sidecar } = await viteFixtureWorker(context, params.sourceRoot);
  const build = `${pkg}/${probe.build}`;
  const compile = async (entryFiles: string[]) =>
    moduleNames(
      await sidecar.call<BundleResult>("bundle", { ...params, entryFiles }),
    ).sort();

  assert.deepEqual(await compile([entry]), [`${pkg}/${probe.source}`, entry]);
  assert.deepEqual(await compile([entry, build]), [build, entry]);
  assert.deepEqual(await compile([entry]), [`${pkg}/${probe.source}`, entry]);
  await sidecar.call("shutdown");
});
