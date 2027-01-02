import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { installPackage } from "./helpers/installed_package.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";

const page = "card/index.mobile.html";
const name = "fixture-nearer-script";
const near = `kit/node_modules/${name}`;
const manifest = JSON.stringify({ name, type: "module" });
const part = (copy: string) => `export default ${JSON.stringify(copy)};`;

const card = (tag: string) =>
  component('import value from "../kit/value";', `<${tag}>{value}</${tag}>`);

/**
 * The nearer copy of a package has no file for the import, so the page shows the farther one. Serve
 * watches each file below `src`, so the importer is beside it.
 */
const files = (compiler: string) => ({
  "mokly.config.json": stylesheetConfig([], { compiler }),
  "src/card.mockup.tsx": card("p"),
  "kit/value.ts": `export { default } from "${name}/dist/part.js";`,
  [`${near}/package.json`]: manifest,
  "store/old/other.txt": "",
  "store/new/part.js": part("near"),
  "store/copy/package.json": manifest,
  "store/copy/dist/part.js": part("near"),
});

async function project(context: TestContext, compiler: string) {
  const root = await consumer(context, files(compiler));
  await installPackage(context, root, name, {
    "package.json": manifest,
    "dist/part.js": part("far"),
  });
  return root;
}

for (const compiler of ["mokly", "vite"]) {
  test(`Serve follows a linked file of a nearer package that gets its target with the ${compiler} compiler`, async (context) => {
    const root = await project(context, compiler);
    await link(
      path.join(root, "store/old/part.js"),
      path.join(root, near, "dist/part.js"),
      "file",
    );
    await withSetupWatch(context, root, async ({ publish, reach, write }) => {
      await reach(page, /<p>far<\/p>/u);
      // Serve can build again after its start, so this save comes first.
      await publish(() => write("src/card.mockup.tsx", card("b")));
      await write("store/old/part.js", part("near"));
      await reach(page, /<b>near<\/b>/u);
    });
  });

  test(`Serve follows a linked folder of a nearer package to another target with the ${compiler} compiler`, async (context) => {
    for (const [folder, before, after] of [
      [`${near}/dist`, "store/old", "store/new"],
      [near, "store/first", "store/copy"],
    ] as const) {
      const root = await project(context, compiler);
      const at = (file: string) => path.join(root, file);
      if (folder === near) await fs.rename(at(near), at(before));
      await link(at(before), at(folder));
      await withSetupWatch(context, root, async ({ publish, reach, write }) => {
        await reach(page, /<p>far<\/p>/u);
        await publish(() => write("src/card.mockup.tsx", card("b")));
        await fs.rm(at(folder));
        await link(at(after), at(folder));
        await reach(page, /<b>near<\/b>/u);
      });
    }
  });
}

test("Serve follows a linked stylesheet of a nearer package that gets its target", async (context) => {
  const site = "styles/kit/site.css";
  const color = (name: string) => `.site { color: ${name} }`;
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig(["kit/site.css"]),
    "src/card.mockup.tsx": component("", "<p>card</p>"),
    "kit/site.css": `@import "${name}/skin.css";`,
    [`${near}/package.json`]: manifest,
    "store/other.txt": "",
  });
  await installPackage(context, root, name, {
    "package.json": manifest,
    "skin.css": color("teal"),
  });
  await link(
    path.join(root, "store/skin.css"),
    path.join(root, near, "skin.css"),
    "file",
  );
  await withSetupWatch(context, root, async ({ publish, reach, write }) => {
    await reach(site, /teal/u);
    await publish(() =>
      write("src/card.mockup.tsx", component("", "<b>card</b>")),
    );
    await write("store/skin.css", color("navy"));
    await reach(site, /navy/u);
  });
});
