import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./native_resolution.js";
import { afterEvidence } from "./sidecar_capture.js";

export interface Lookup {
  name: string;
  /** The project, with an entry and without the `earlier` file. */
  files: Record<string, string> | ((root: string) => Record<string, string>);
  selected: string;
  /** Files that esbuild does not look for before `selected`. */
  unrelated: string[];
  /** The file that esbuild selects when it is present. */
  earlier: string;
  /** The file that esbuild selects instead of `earlier` when `earlier` is present. */
  fresh?: string;
  links?: Record<string, string>;
  resolution?: Partial<BundleParams["moduleResolution"]>;
}

export const manifest = (value: object) => JSON.stringify(value);

async function project(root: string, lookup: Lookup): Promise<BundleParams> {
  const { files } = lookup;
  for (const [file, text] of Object.entries(
    typeof files === "function" ? files(root) : files,
  ))
    await write(path.join(root, file), text);
  for (const [file, target] of Object.entries(lookup.links ?? {}))
    await link(
      path.join(root, target),
      path.join(root, file),
      path.extname(target) ? "file" : "junction",
    );
  return nativeParams(root, {}, lookup.resolution);
}

/** An unrelated file keeps the reuse, and an earlier file of the lookup ends it. */
export function testReuse(lookup: Lookup): void {
  test(`reuse ends only for a file earlier in the lookup: ${lookup.name}`, async (context) => {
    const root = await nativeRoot(context);
    const params = await project(root, lookup);
    const { generation, result } = await bundle(params, build);
    assert.equal(result.compiled.reuseEvidence.complete, true);
    assert.ok(moduleNames(result).includes(lookup.selected));
    const reused = async () => (await reuse([generation], params))?.id;
    assert.equal(await reused(), generation.id);

    for (const file of lookup.unrelated) await write(path.join(root, file), "");
    assert.equal(await reused(), generation.id);

    await write(path.join(root, lookup.earlier), "");
    assert.equal(await reused(), undefined);
    const fresh = moduleNames((await bundle(params, build)).result);
    assert.ok(fresh.includes(lookup.fresh ?? lookup.earlier), fresh.join());
  });
}

/** A file that goes after the capture cannot leave the evidence complete. */
export function testWindow(lookup: Lookup, specifier: string): void {
  test(`reuse ends when the compile did not see ${lookup.name}`, async (context) => {
    const root = await nativeRoot(context);
    const params = await project(root, lookup);
    const earlier = path.join(root, lookup.earlier);
    await write(earlier, "");
    const compile: typeof build = (options) => {
      afterEvidence(options, async (args) => {
        if (args.path === specifier) await fs.rm(earlier, { force: true });
      });
      return build(options);
    };
    const { generation, result } = await bundle(params, compile);
    assert.ok(moduleNames(result).includes(lookup.selected));
    assert.equal(result.compiled.reuseEvidence.complete, false);
    await write(earlier, "");
    assert.equal((await reuse([generation], params))?.id, undefined);
  });
}
