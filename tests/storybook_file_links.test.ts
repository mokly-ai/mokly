import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { reactViteMain } from "./fixtures/storybook_vite.js";
import { link, nativeRoot, write } from "./helpers/native_resolution.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

const preview = "export default {};";

/** The import links of a stories file whose part has the folder `.storybook`. */
async function importLinks(
  context: TestContext,
  vite: boolean,
  files: Record<string, string>,
  links: Record<string, string>,
): Promise<string[] | undefined> {
  const root = await fs.realpath(await nativeRoot(context));
  await write(path.join(root, "one.stories.jsx"), "export const One = {};");
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  for (const [file, target] of Object.entries(links)) {
    const real = path.join(root, target);
    const folder = (await fs.stat(real)).isDirectory();
    await link(real, path.join(root, file), folder ? "junction" : "file");
  }
  await link(path.resolve("node_modules"), path.join(root, "node_modules"));
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { compiled } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      ...(vite && { vite }),
      sourceRoot: root,
      entryFiles: [],
      storiesFiles: ["one.stories.jsx"],
      parts: [{ storybook: ".storybook" }],
    }),
  );
  return compiled.importLinks;
}

for (const vite of [false, true]) {
  const compiler = vite ? "Vite" : "esbuild";
  const main = { "config/main.mjs": reactViteMain };
  // The esbuild compile reads no main file of a folder.
  const mainLinks = vite ? [".storybook/main.mjs"] : [];

  test(`${compiler} names the link by which it reads a preview file`, async (context) => {
    assert.deepEqual(
      await importLinks(
        context,
        vite,
        {
          ...main,
          // Mokly skips a folder with the name of a preview file.
          ".storybook/preview.js/index.js": "",
          "config/preview.jsx": preview,
          "other/preview.jsx": "",
        },
        {
          "second.jsx": "config/preview.jsx",
          ".storybook/main.mjs": "config/main.mjs",
          ".storybook/preview.jsx": "second.jsx",
          ".storybook/preview.mjs": "other/preview.jsx",
        },
      ),
      [".storybook/preview.jsx", "second.jsx", ...mainLinks],
    );
  });

  test(`${compiler} names the files of a Storybook folder that is a link`, async (context) => {
    assert.deepEqual(
      await importLinks(
        context,
        vite,
        { ...main, "config/preview.jsx": preview },
        { ".storybook": "config" },
      ),
      [".storybook/preview.jsx", ...mainLinks],
    );
  });

  test(`${compiler} names no Storybook link that the folder does not need`, async (context) => {
    assert.equal(
      await importLinks(
        context,
        vite,
        {
          ".storybook/main.mjs": reactViteMain,
          ".storybook/preview.mjs": preview,
        },
        { ".storybook/preview.jsx": ".storybook/preview.mjs" },
      ),
      undefined,
    );
  });
}
