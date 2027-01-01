import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const files = (folder: string, copy: string) => ({
  [`${folder}/theme.css`]: `.${copy} { color: teal }`,
  [`${folder}/value.js`]: `export default "${copy}";`,
});
const manifest = '{"name":"ui","type":"module"}';
const near = "src/parts/node_modules/ui";

for (const linked of [false, true])
  test(`Serve follows a file of the nearer ${linked ? "linked" : "installed"} package that goes and returns`, async (context) => {
    const folder = linked ? "packages/ui" : near;
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig(["src/parts/site.css"]),
      "vite.config.ts": 'export default { ssr: { noExternal: ["ui"] } };',
      "src/parts/card.mockup.tsx": component(
        'import value from "ui/dist/value.js"; import "ui/dist/theme.css";',
        "<p>{value}</p>",
      ),
      "src/parts/site.css": '@import "ui/dist/theme.css";',
      "src/node_modules/ui/package.json": manifest,
      ...files("src/node_modules/ui/dist", "far"),
      [`${folder}/package.json`]: manifest,
      ...files(`${folder}/dist`, "near"),
    });
    if (linked) {
      await fs.mkdir(path.join(root, path.dirname(near)), { recursive: true });
      await fs.symlink(
        path.join(root, folder),
        path.join(root, near),
        "junction",
      );
    }
    await withSetupWatch(context, root, async ({ read, reach, write }) => {
      const reached = async (copy: string) => {
        await reach(
          "card/index.mobile.html",
          new RegExp(`<p>${copy}</p>`, "u"),
        );
        for (const route of [
          "styles/src/parts/site.css",
          "styles/src/parts/card.mockup.tsx.css",
        ])
          await reach(route, new RegExp(`\\.${copy} `, "u"));
      };
      await reached("near");
      await fs.rm(path.join(root, folder, "dist"), { recursive: true });
      await reached("far");
      for (const [file, text] of Object.entries(files(folder, "near")))
        await write(file.replace(folder, `${folder}/dist`), text);
      await reached("near");
      assert.match(await read("styles/src/parts/site.css"), /\.near /u);
    });
  });

test("Serve follows a removed file of a package that Node loads, and its return", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "vite.config.ts": "export default {};",
    "src/card.mockup.tsx": component(
      'import value from "ui/dist/value";',
      "<p>{value}</p>",
    ),
    "src/node_modules/ui/package.json": '{"name":"ui"}',
    "src/node_modules/ui/dist/value.js": 'module.exports = "file";',
    "src/node_modules/ui/dist/value/index.js": 'module.exports = "folder";',
  });
  await withSetupWatch(context, root, async ({ reach, remove, write }) => {
    const reached = (value: string) =>
      reach("card/index.mobile.html", new RegExp(`<p>${value}</p>`, "u"));
    await reached("file");
    await remove("src/node_modules/ui/dist/value.js");
    await reached("folder");
    await write(
      "src/node_modules/ui/dist/value.js",
      'module.exports = "again";',
    );
    await reached("again");
  });
});
