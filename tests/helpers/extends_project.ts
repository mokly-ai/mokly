import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import type { TestContext } from "node:test";

import { build } from "esbuild";

import type { BundleCapture } from "../../packages/mokly/src/generated/sidecar/BundleCapture.js";
import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../../packages/mokly/src/sidecar/bundle.js";
import type { Bundled } from "../../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../../packages/mokly/src/sidecar/compiled.js";
import { evaluate } from "../../packages/mokly/src/sidecar/evaluate.js";

import { link, nativeParams, nativeRoot, write } from "./native_resolution.js";

export type Files = Record<string, string>;

export interface ExtendsCase {
  name: string;
  /** The files of the project. `$ROOT` is the real root of the fixture. */
  files: Files;
  /** The files that appear or change after the first compile. */
  change: Files;
  /** The link of the installed `fixture-config`, before and after the change. */
  store?: [string, string];
  /** The capture modes of the case, or both. */
  modes?: BundleCapture[];
}

/** The installed package whose files a configuration extends. */
export const config = "node_modules/fixture-config/";

export const extending = (extension: string | string[]) =>
  JSON.stringify({ extends: extension });

export const mapping = (...targets: string[]) =>
  JSON.stringify({
    compilerOptions: {
      paths: { fixture: targets.map((name) => `\${configDir}/src/${name}.js`) },
    },
  });

export const manifest = (fields: object) =>
  JSON.stringify({ name: "fixture-config", ...fields });

export async function save(root: string, files: Files): Promise<void> {
  for (const [file, text] of Object.entries(files))
    await write(
      path.join(root, file),
      text.replaceAll("$ROOT", root.replaceAll("\\", "/")),
    );
}

/** Save an entry that imports `fixture`, with an old and a new module for it. */
export const saveProject = (root: string, files: Files) =>
  save(root, {
    "package.json": "{}",
    "entry.mjs": "export {value} from 'fixture';",
    "src/old.js": "export const value='old';",
    "src/new.js": "export const value='new';",
    ...files,
  });

export const compiledValue = ({ generation }: Bundled) =>
  evaluate(generation).entries["entry.mjs"]!.value;

export const compileProject = (
  params: BundleParams,
  capture: BundleCapture,
  compile: typeof build = build,
) => bundle(params, compile, undefined, undefined, capture);

/** Whether the first compile is reused in place of a new one. */
export const reused = async (
  { generation }: Bundled,
  params: BundleParams,
  capture: BundleCapture,
) =>
  (await reuse([generation], params, capture))?.runtimeKey ===
  generation.runtimeKey;

/** The first compile has evidence, and its reuse ends with the change. */
export async function assertReuseEnds(
  context: TestContext,
  { files, change, store, modes = ["full", "serveEdit"] }: ExtendsCase,
): Promise<void> {
  for (const capture of modes) {
    const root = await nativeRoot(context);
    const installed = path.join(root, "node_modules/fixture-config");
    await saveProject(root, files);
    if (store) await link(path.join(root, store[0]), installed);
    const params = nativeParams(root);

    const first = await compileProject(params, capture);
    assert.equal(compiledValue(first), "old", capture);
    const { complete, uncaptured } = first.result.compiled.reuseEvidence;
    assert.deepEqual(
      { complete, uncaptured },
      capture === "full"
        ? { complete: true, uncaptured: undefined }
        : { complete: false, uncaptured: "serveEdit" },
    );
    assert.equal(
      await reused(first, params, capture),
      true,
      `${capture} reuse without a change`,
    );

    if (store) {
      await fs.rm(installed, { recursive: true });
      await link(path.join(root, store[1]), installed);
    }
    await save(root, change);
    assert.equal(
      compiledValue(await compileProject(params, capture)),
      "new",
      capture,
    );
    assert.equal(
      await reused(first, params, capture),
      false,
      `${capture} reuse after the change`,
    );
  }
}
