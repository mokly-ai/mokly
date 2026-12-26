import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { viteFixtureWorker } from "./fixtures/vite/support.js";
import { entry, pkg, workspace } from "./fixtures/vite_workspace.js";
import type { Side } from "./fixtures/vite_workspace.js";
import { link, moduleNames, write } from "./helpers/native_resolution.js";

const shared = "node_modules/@acme/layout";
const built = `${pkg}/compiled/value.js`;
const source = `${pkg}/source/value.ts`;
const folders = (outDir: string) =>
  JSON.stringify({
    compilerOptions: {
      rootDir: "${configDir}/source",
      outDir: "${configDir}/" + outDir,
    },
  });

interface LayoutEdit {
  name: string;
  extends: string;
  files: Record<string, string>;
  links?: Record<string, string>;
  edit: (root: string) => Promise<void>;
  modules: [before: string, after: string];
}

const edits: LayoutEdit[] = [
  {
    name: "a local base file starts to match the build folder",
    extends: "./layout.json",
    files: { [`${pkg}/layout.json`]: folders("other") },
    edit: (root) =>
      write(path.join(root, pkg, "layout.json"), folders("compiled")),
    modules: [built, source],
  },
  {
    name: "a shared base file starts to match the build folder",
    extends: "@acme/layout",
    files: { [`${shared}/tsconfig.json`]: folders("other") },
    edit: (root) =>
      write(path.join(root, shared, "tsconfig.json"), folders("compiled")),
    modules: [built, source],
  },
  {
    name: "a Yarn PnP file appears above the package",
    extends: "@acme/layout",
    files: { [`${shared}/tsconfig.json`]: folders("compiled") },
    edit: (root) => write(path.join(root, "packages/.pnp.cjs"), ""),
    modules: [source, built],
  },
  {
    name: "a folder becomes the base file",
    extends: "@acme/layout/base",
    files: {
      [`${shared}/base.json`]: folders("other"),
      [`${shared}/base/notes.txt`]: "",
    },
    edit: async (root) => {
      const file = path.join(root, shared, "base");
      await fs.rm(file, { recursive: true });
      await write(file, folders("compiled"));
    },
    modules: [built, source],
  },
  {
    name: "the link of the configuration package moves",
    extends: "@acme/layout",
    files: {
      "packages/first/tsconfig.json": folders("other"),
      "packages/second/tsconfig.json": folders("compiled"),
    },
    links: { [shared]: "packages/first" },
    edit: async (root) => {
      await fs.rm(path.join(root, shared));
      await link(path.join(root, "packages/second"), path.join(root, shared));
    },
    modules: [built, source],
  },
  {
    name: "the package configuration itself changes",
    extends: "./layout.json",
    files: { [`${pkg}/layout.json`]: folders("other") },
    edit: (root) =>
      write(path.join(root, pkg, "tsconfig.json"), folders("compiled")),
    modules: [built, source],
  },
];

const kept = "src/kept.ts";

/** Compile a kept module that imports the workspace package, and edit only its importer. */
async function layoutWorker(
  context: TestContext,
  side: Side,
  base: string,
  files: Record<string, string>,
  links: Record<string, string> = {},
) {
  const fixture = await workspace(context, {
    specifier: "local",
    build: "compiled/value.js",
    source: "source/value.ts",
    keepBaseBuild: true,
  });
  const { head } = fixture.roots;
  for (const [file, text] of Object.entries({
    [`${pkg}/tsconfig.json`]: JSON.stringify({ extends: base }),
    [kept]: 'export { value } from "local";',
    [entry]: 'export { value } from "./kept";',
  }))
    await fixture.write(side, file, text);
  for (const [file, text] of Object.entries(files))
    await fixture.write("head", file, text);
  for (const [file, target] of Object.entries(links))
    await link(
      path.resolve(head, target),
      path.join(file.startsWith(pkg) ? fixture.roots[side] : head, file),
    );
  const worker = await viteFixtureWorker(context, fixture.roots[side]);
  return {
    head,
    worker,
    bundle: () =>
      worker.sidecar.call<BundleResult>("bundle", fixture.params(side)),
    editImporter: () =>
      fixture.write(side, entry, 'export { value as edited } from "./kept";'),
  };
}

const selected = (result: BundleResult) =>
  moduleNames(result).filter((file) => file !== entry && file !== kept);

for (const { name, extends: base, files, links, edit, modules } of edits)
  test(`a Vite worker gives the module of a new worker after ${name}`, async (context) => {
    const { head, worker, bundle, editImporter } = await layoutWorker(
      context,
      "head",
      base,
      files,
      links,
    );
    const [before, after] = modules;
    assert.deepEqual(selected(await bundle()), [before]);
    await editImporter();
    assert.deepEqual(selected(await bundle()), [before]);
    await edit(head);
    await assert.rejects(bundle(), { code: "fresh-worker-required" });
    await worker.replaceWorker();
    assert.deepEqual(selected(await bundle()), [after]);
    await worker.sidecar.call("shutdown");
  });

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
    const inputs = ({ compiled }: BundleResult) => compiled.metadataInputs;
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
