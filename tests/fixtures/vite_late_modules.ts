import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../../packages/mokly/src/generated/sidecar/ExpectedWrites.js";
import { fileDigest } from "../../packages/mokly/src/sidecar/file-digests.js";
import { link } from "../helpers/native_resolution.js";

import { reviewFixture, reviewPage } from "./vite_review.js";
import type { ReviewFixture } from "./vite_review.js";

interface LateModules extends ReviewFixture {
  /** The working tree, which holds the installation of both sides. */
  dependencies: string;
  digest(file: string): Promise<string | null>;
  bundle(expectedWrites?: ExpectedWrites): Promise<BundleResult>;
  /** Give a bundle to a new process, which can then render its pages. */
  restore(bundle: BundleResult): Promise<void>;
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
  env?: NodeJS.ProcessEnv,
): Promise<LateModules> {
  const fixture = await reviewFixture(context, side, "vite", env);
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
    restore: async (bundle: BundleResult) => {
      await fixture.replaceWorker();
      const { params } = fixture;
      await fixture.sidecar.call("restoreGeneration", { ...bundle, params });
    },
    shutdown: () => fixture.sidecar.call("shutdown"),
  };
}

/** What a plugin loads, and how a file or a link selects it. */
export interface Choice {
  load: string;
  files?: Record<string, string> | undefined;
  /** The target of each link. */
  links?: Record<string, string>;
  env?: NodeJS.ProcessEnv;
}

export const late = "tools/late.cjs";
export const navy = 'exports.color = "navy";';
export const at = (file: string) => `import.meta.dirname + "/${file}"`;

/** A plugin that gives each page the color of `load`, after `before`. */
export async function chosen(
  context: TestContext,
  { load, files = {}, links = {}, env }: Choice,
  before = "",
) {
  const sources = {
    "vite.config.mjs": config(transform(`(${before} ${load})`)),
    [late]: navy,
    ...files,
  };
  const fixture = await lateModules(context, sources, "head", env);
  for (const [file, target] of Object.entries(links))
    await link(path.join(fixture.root, target), path.join(fixture.root, file));
  return fixture;
}
