import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../../packages/mokly/src/generated/sidecar/ExpectedWrites.js";
import { fileDigest } from "../../packages/mokly/src/sidecar/file-digests.js";

import { reviewFixture, reviewPage } from "./vite_review.js";
import type { ReviewFixture } from "./vite_review.js";

interface LateModules extends ReviewFixture {
  /** The working tree, which holds the installation of both sides. */
  dependencies: string;
  digest(file: string): Promise<string | null>;
  bundle(expectedWrites?: ExpectedWrites): Promise<BundleResult>;
  shutdown(): Promise<unknown>;
}

export const entry = "src/review.mockup.ts";
export const made = "tools/made.cjs";
export const unexpected = { files: [] };

/** A Vite config whose one plugin has `hooks`. Its statements `before` run with the config. */
export const config = (hooks: string, before = "") => `
  import fs from "node:fs";
  import { createRequire } from "node:module";
  const load = createRequire(import.meta.url);
  const write = (text) =>
    fs.writeFileSync(import.meta.dirname + "/${made}", text + " // " + process.hrtime.bigint());
  ${before}
  export default { plugins: [{ name: "late", enforce: "pre", ${hooks} }] };`;

/** A hook that gives each page the value of `color`. */
export const transform = (color: string) => `async transform(code, id) {
  if (!id.endsWith(".mockup.ts") || !code.includes("__COLOR__")) return;
  return code.replace("__COLOR__", JSON.stringify(${color}));
}`;

const files = {
  [entry]: reviewPage("__COLOR__"),
  "tools/color.cjs": 'exports.color = require("./inner.cjs");',
  "tools/inner.cjs": 'module.exports = "navy";',
};

export async function lateModules(
  context: TestContext,
  sources: Record<string, string>,
  side: "head" | "base" = "head",
): Promise<LateModules> {
  const fixture = await reviewFixture(context, side);
  const dependencies = fixture.params.repositoryRoots[0]!;
  for (const [file, text] of Object.entries({ ...files, ...sources }))
    await fixture.write(file, text);
  return {
    ...fixture,
    dependencies,
    digest: (file: string) => fileDigest(path.join(fixture.root, file)),
    bundle: (expectedWrites?: ExpectedWrites) =>
      fixture.sidecar.call<BundleResult>("bundle", {
        ...fixture.params,
        ...(expectedWrites && { capture: "serveEdit", expectedWrites }),
      }),
    shutdown: () => fixture.sidecar.call("shutdown"),
  };
}
