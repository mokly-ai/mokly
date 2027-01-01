import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";

const page = "card/index.mobile.html";
const near = "src/parts/node_modules/script";
const manifest = '{"name":"script","type":"module"}';
const part = (copy: string) => `export default ${JSON.stringify(copy)};`;

/** The nearer copy of a package has no file for the import, so the page shows the farther one. */
const files = (compiler: string) => ({
  "mokly.config.json": stylesheetConfig([], { compiler }),
  "src/card.mockup.tsx": component(
    'import value from "./parts/value";',
    "<p>{value}</p>",
  ),
  "src/parts/value.ts": 'export { default } from "script/dist/part.js";',
  "src/node_modules/script/package.json": manifest,
  "src/node_modules/script/dist/part.js": part("far"),
  [`${near}/package.json`]: manifest,
  "store/old/other.txt": "",
  "store/new/part.js": part("near"),
  "store/copy/package.json": manifest,
  "store/copy/dist/part.js": part("near"),
});

for (const compiler of ["mokly", "vite"]) {
  test(`Serve follows a linked file of a nearer package that gets its target with the ${compiler} compiler`, async (context) => {
    const root = await consumer(context, files(compiler));
    await link(
      path.join(root, "store/old/part.js"),
      path.join(root, near, "dist/part.js"),
      "file",
    );
    await withSetupWatch(context, root, async ({ reach, write }) => {
      await reach(page, /<p>far<\/p>/u);
      await write("store/old/part.js", part("near"));
      await reach(page, /<p>near<\/p>/u);
    });
  });

  test(`Serve follows a linked folder of a nearer package to another target with the ${compiler} compiler`, async (context) => {
    for (const [folder, before, after] of [
      [`${near}/dist`, "store/old", "store/new"],
      [near, "store/first", "store/copy"],
    ] as const) {
      const root = await consumer(context, files(compiler));
      const at = (file: string) => path.join(root, file);
      if (folder === near) await fs.rename(at(near), at(before));
      await link(at(before), at(folder));
      await withSetupWatch(context, root, async ({ reach }) => {
        await reach(page, /<p>far<\/p>/u);
        await fs.rm(at(folder));
        await link(at(after), at(folder));
        await reach(page, /<p>near<\/p>/u);
      });
    }
  });
}

test("Serve follows a linked stylesheet of a nearer package that gets its target", async (context) => {
  const site = "styles/src/parts/site.css";
  const color = (name: string) => `.site { color: ${name} }`;
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig(["src/parts/site.css"]),
    "src/card.mockup.tsx": component("", "<p>card</p>"),
    "src/parts/site.css": '@import "script/skin.css";',
    "src/node_modules/script/package.json": manifest,
    "src/node_modules/script/skin.css": color("teal"),
    [`${near}/package.json`]: manifest,
    "store/other.txt": "",
  });
  await link(
    path.join(root, "store/skin.css"),
    path.join(root, near, "skin.css"),
    "file",
  );
  await withSetupWatch(context, root, async ({ reach, write }) => {
    await reach(site, /teal/u);
    await write("store/skin.css", color("navy"));
    await reach(site, /navy/u);
  });
});
