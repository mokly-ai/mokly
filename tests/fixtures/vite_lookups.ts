import path from "node:path";
import type { TestContext } from "node:test";

import type { ViteCssResult } from "../../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import type { ViteTestPackage } from "./vite/support.js";
import { reviewFixture } from "./vite_review.js";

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
    transform: (stylesheet: string) =>
      fixture.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: fixture.params,
        stylesheet,
        file: path.join(fixture.root, stylesheet),
      }),
  });
}
