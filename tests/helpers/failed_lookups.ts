import assert from "node:assert/strict";
import path from "node:path";
import type { TestContext } from "node:test";

import type { BundlePart } from "../../packages/mokly/src/generated/sidecar/BundlePart.js";
import type { Dependency } from "../../packages/mokly/src/generated/sidecar/Dependency.js";

import { nativeRoot, write } from "./native_resolution.js";
import { bundleParams, cssParams, startSidecar } from "./sidecar.js";

type Lookups = Record<string, string | null>;

/** The error text, the lookups, and the reported folders of a request that must fail. */
export async function failure(request: Promise<unknown>) {
  const error = await request.then(
    () => assert.fail("the request must fail"),
    (error: Error & { lookups?: Lookups; folders?: Dependency[] }) => error,
  );
  const { message, lookups = {}, folders = [] } = error;
  return { message, lookups, folders };
}

/** A project in a new folder, with a bundle request and a PostCSS request for it. */
export async function project(
  context: TestContext,
  files: Record<string, string>,
) {
  const root = await nativeRoot(context);
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const moduleResolution = {
    ...bundleParams().moduleResolution,
    aliases: { aliased: "old" },
    packageRoots: [root],
  };
  const bundle = (compiler: { vite?: true; parts?: BundlePart[] } = {}) =>
    sidecar.call(
      "bundle",
      bundleParams({
        sourceRoot: root,
        entryFiles: ["app/entry.ts"],
        parts: [{}],
        storiesFiles: [],
        moduleResolution,
        ...compiler,
      }),
    );
  const css = () =>
    sidecar.call(
      "processCss",
      cssParams({
        sourceRoot: root,
        postcss: "config/postcss.mjs",
        sourcePath: "app/view.css",
        text: "a{}",
        moduleResolution,
      }),
    );
  return { root, bundle, css };
}
