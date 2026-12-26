import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { pkg, stylesheet } from "./fixtures/vite_workspace.js";
import {
  built,
  folders,
  layoutWorker,
  registry,
  selected,
  shared,
  source,
} from "./fixtures/vite_workspace_layout.js";
import { link, write } from "./helpers/native_resolution.js";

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
    edit: (root) => write(path.join(root, registry), ""),
    modules: [source, built],
  },
  {
    name: "a folder becomes a Yarn PnP file",
    extends: "@acme/layout",
    files: {
      [`${shared}/tsconfig.json`]: folders("compiled"),
      [`${registry}/notes.txt`]: "",
    },
    edit: async (root) => {
      await fs.rm(path.join(root, registry), { recursive: true });
      await write(path.join(root, registry), "");
    },
    modules: [source, built],
  },
  {
    name: "the link of a Yarn PnP file leaves the allowed roots",
    extends: "@acme/layout",
    files: {
      [`${shared}/tsconfig.json`]: folders("compiled"),
      "packages/registry.cjs": "",
      "../out/registry.cjs": "",
    },
    links: { [registry]: "packages/registry.cjs" },
    edit: async (root) => {
      await fs.rm(path.join(root, registry));
      await link(
        path.join(root, "../out/registry.cjs"),
        path.join(root, registry),
      );
    },
    modules: [built, source],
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

test("a Vite worker without a bundle follows the layout that a stylesheet used", async (context) => {
  const { head, worker, transform } = await layoutWorker(
    context,
    "head",
    "./layout.json",
    {
      [`${pkg}/layout.json`]: folders("other"),
      "vite.config.mjs": `export default { plugins: [{
        name: "color",
        enforce: "pre",
        async transform(code, id) {
          if (!id.endsWith("/workspace.css?inline")) return;
          const module = await this.resolve("./kept.ts", id);
          await this.load({ id: module.id });
          const { code: kept } = await this.environment.transformRequest(module.id);
          return code.replace("COLOR", kept.includes("source") ? "teal" : "red");
        },
      }] };`,
      [stylesheet]: ".site { color: COLOR }",
    },
  );
  assert.match((await transform()).text, /red/u);
  assert.match((await transform()).text, /red/u);
  await write(path.join(head, pkg, "layout.json"), folders("compiled"));
  await assert.rejects(transform(), { code: "fresh-worker-required" });
  await worker.replaceWorker();
  assert.match((await transform()).text, /teal/u);
  await worker.sidecar.call("shutdown");
});
