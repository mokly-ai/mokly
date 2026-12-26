import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../../packages/mokly/src/generated/sidecar/ExpectedWrites.js";
import type { ViteCssResult } from "../../packages/mokly/src/generated/sidecar/ViteCssResult.js";
import { link, moduleNames } from "../helpers/native_resolution.js";

import { viteFixtureWorker } from "./vite/support.js";
import { entry, pkg, stylesheet, workspace } from "./vite_workspace.js";
import type { Side } from "./vite_workspace.js";

export const shared = "node_modules/@acme/layout";
export const registry = "packages/.pnp.cjs";
export const built = `${pkg}/compiled/value.js`;
export const source = `${pkg}/source/value.ts`;
export const folders = (outDir: string) =>
  JSON.stringify({
    compilerOptions: {
      rootDir: "${configDir}/source",
      outDir: "${configDir}/" + outDir,
    },
  });

export const kept = "src/kept.ts";

/** Compile a kept module that imports the workspace package, and edit only its importer. */
export async function layoutWorker(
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
      path.extname(target) ? "file" : "junction",
    );
  const worker = await viteFixtureWorker(context, fixture.roots[side]);
  return {
    head,
    side: fixture.roots[side],
    worker,
    bundle: (file = entry, expectedWrites?: ExpectedWrites) =>
      worker.sidecar.call<BundleResult>("bundle", {
        ...fixture.params(side),
        entryFiles: [file],
        ...(expectedWrites && { expectedWrites }),
      }),
    transform: (file = stylesheet, parts?: Array<{ dir: string }>, index = 0) =>
      worker.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: {
          ...fixture.params(side),
          entryFiles: [],
          ...(parts && { parts, fileParts: {} }),
        },
        stylesheet: file,
        file: path.join(fixture.roots[side], file),
        ...(parts && { owner: { kind: "part", index } }),
      }),
    editImporter: () =>
      fixture.write(side, entry, 'export { value as edited } from "./kept";'),
  };
}

/** The files of a bundle, without its entry and the module that Vite keeps. */
export const selected = (result: BundleResult) =>
  moduleNames(result).filter((file) => file !== entry && file !== kept);
