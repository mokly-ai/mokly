import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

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

test("Vite resolves a bundled import again after a stylesheet request repeats its lookup", async (context) => {
  const fixture = await workspace(context, probe);
  const params = fixture.params("head");
  const build = `${pkg}/${probe.build}`;
  await fixture.write("head", entry, 'export { value } from "local";');
  await fixture.write(
    "head",
    "vite.config.mjs",
    `export default { plugins: [{ name: "repeat-lookup",
       async transform(code, id) {
         if (!id.includes("theme.css")) return;
         const { id: value } = await this.resolve("local",
           ${JSON.stringify(path.join(params.sourceRoot, entry))});
         return "/* " + value + " */" + code;
       } }] };`,
  );
  const { sidecar } = await viteFixtureWorker(context, params.sourceRoot);
  const compile = async (entryFiles: string[]) =>
    moduleNames(
      await sidecar.call<BundleResult>("bundle", { ...params, entryFiles }),
    ).sort();

  assert.deepEqual(await compile([entry, build]), [build, entry]);
  const stylesheet = `${pkg}/src/theme.css`;
  const { text } = await sidecar.call<ViteCssResult>("transformViteCss", {
    setup: { ...params, entryFiles: [], fileParts: {} },
    stylesheet,
    file: path.join(params.sourceRoot, stylesheet),
  });
  assert.match(text, /packages\/local\/src\/value\.ts/);
  assert.deepEqual(await compile([entry]), [`${pkg}/${probe.source}`, entry]);
  await sidecar.call("shutdown");
});
