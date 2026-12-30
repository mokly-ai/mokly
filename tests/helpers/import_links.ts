import path from "node:path";
import type { TestContext } from "node:test";

import type { BundleParams } from "../../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { BundleResult } from "../../packages/mokly/src/generated/sidecar/BundleResult.js";

import {
  link,
  nativeParams,
  nativeRoot,
  packageAt,
  write,
} from "./native_resolution.js";
import { startSidecar } from "./sidecar.js";

/** The import links of a project whose folder `lib` has each module. */
export async function importLinks(
  context: TestContext,
  files: Record<string, string>,
  folders: Record<string, string>,
  overrides: Partial<BundleParams> = {},
  resolution: Partial<BundleParams["moduleResolution"]> = {},
): Promise<string[] | undefined> {
  const root = await nativeRoot(context);
  for (const name of ["a", "b", "c", "d", "e"])
    await write(path.join(root, `lib/${name}.js`), 'export default "text";');
  await write(path.join(root, "lib/types.ts"), "export type Text = string;");
  await write(path.join(root, "lib/skin.css"), "p { color: red }");
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  for (const [file, target] of Object.entries(folders))
    await link(path.join(root, target), path.join(root, file));
  await link(path.join(root, "lib/a.js"), path.join(root, "alias.js"), "file");
  await packageAt(
    path.join(root, "vendor/local"),
    "local",
    "export default 1;",
  );
  await link(path.join(root, "vendor/local"), path.join(root, "packages/ui"));
  await link(
    path.join(root, "packages/ui"),
    path.join(root, "node_modules/local"),
  );
  await link(
    path.resolve("node_modules/vite"),
    path.join(root, "node_modules/vite"),
  );
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { compiled } = await sidecar.call<BundleResult>(
    "bundle",
    nativeParams(root, overrides, {
      packageRoots: [root, path.resolve(".")],
      ...resolution,
    }),
  );
  return compiled.importLinks;
}

/** An entry that uses the default value of each import. */
export const used = (specifiers: readonly string[]) =>
  specifiers
    .map(
      (name, index) =>
        `import value${index} from ${JSON.stringify(name)}; console.log(value${index});`,
    )
    .join("\n");
