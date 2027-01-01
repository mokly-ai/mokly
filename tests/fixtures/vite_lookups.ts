import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../../packages/mokly/src/generated/sidecar/ExpectedWrites.js";
import type { ViteCssResult } from "../../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import type { ViteTestPackage } from "./vite/support.js";
import { reviewFixture } from "./vite_review.js";

/**
 * Send a request as the core repeats it: each one names the lookup directories that the
 * last one changed, because another worker can answer it.
 */
export function repeatedRequest<T extends BundleResult | ViteCssResult>(
  request: (expected: { expectedWrites: ExpectedWrites }) => Promise<T>,
) {
  let directories: ExpectedWrites["directories"];
  return async () => {
    const result = await request({
      expectedWrites: { files: [], ...(directories && { directories }) },
    });
    const reply: BundleResult | ViteCssResult = result;
    if (!("compiled" in reply)) directories = reply.changedDirectories;
    else if (!reply.reused)
      directories = reply.compiled.vite?.changedDirectories;
    return result;
  };
}

/** A review project that adds packages at chosen folders and transforms one stylesheet. */
export async function lookupFixture(
  context: TestContext,
  vite: ViteTestPackage,
) {
  const fixture = await reviewFixture(context, "head", vite);
  await fixture.write(
    "vite.config.ts",
    `import { resolve } from "node:path";
    export default { resolve: { alias: { "@": resolve(import.meta.dirname, "src/aliased") } } };`,
  );
  const installed = async (directory: string, name: string, color: string) => {
    await fixture.write(
      `${directory}/node_modules/${name}/package.json`,
      JSON.stringify({
        name,
        type: "module",
        exports: { ".": "./index.js", "./theme": "./theme.css" },
      }),
    );
    await fixture.write(
      `${directory}/node_modules/${name}/index.js`,
      `export default "${name}";`,
    );
    await fixture.write(
      `${directory}/node_modules/${name}/theme.css`,
      `.${name} { color: ${color} }`,
    );
  };
  return Object.assign(fixture, {
    installed,
    repeatedBundle: repeatedRequest((expected) =>
      fixture.sidecar.call<BundleResult>("bundle", {
        ...fixture.params,
        ...expected,
      }),
    ),
    transform: (stylesheet: string, expected: object = {}) =>
      fixture.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: fixture.params,
        stylesheet,
        file: path.join(fixture.root, stylesheet),
        ...expected,
      }),
  });
}
