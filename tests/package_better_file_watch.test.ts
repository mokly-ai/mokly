import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { link } from "./helpers/native_resolution.js";

const value = (text: string) => `export default ${JSON.stringify(text)};`;

for (const compiler of ["mokly", "vite"])
  test(`Serve follows a better file of the package that supplies an import with the ${compiler} compiler`, async (context) => {
    const vite = compiler === "vite";
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig(vite ? ["src/site.css"] : [], {
        compiler,
      }),
      "src/card.mockup.tsx": component(
        'import dir from "ui/dir"; import kit from "kit";',
        "<p>{dir} {kit}</p>",
      ),
      "src/site.css": '@import "skins/skin";',
      "src/node_modules/ui/package.json": '{"name":"ui","type":"module"}',
      "src/node_modules/ui/dir/index.js": value("folder"),
      "src/node_modules/skins/package.json":
        '{"name":"skins","exports":{"./skin":"./skin"}}',
      "src/node_modules/skins/skin.css": ".folder { color: teal }",
      "packages/kit/package.json":
        '{"name":"kit","type":"module","main":"lib"}',
      "packages/kit/lib/index.js": value("folder"),
    });
    await link(
      path.join(root, "packages/kit"),
      path.join(root, "src/node_modules/kit"),
    );
    await withSetupWatch(context, root, async ({ reach, write, remove }) => {
      const page = (dir: string, kit: string) =>
        reach(
          "card/index.mobile.html",
          new RegExp(`<p>${dir}(?:<!-- -->)? (?:<!-- -->)?${kit}</p>`, "u"),
        );
      await page("folder", "folder");
      await write("src/node_modules/ui/dir.js", value("file"));
      await page("file", "folder");
      await write("packages/kit/lib.js", value("file"));
      await page("file", "file");
      await write("packages/kit/lib.js", value("edited"));
      await page("file", "edited");
      await remove("packages/kit/lib.js");
      await page("file", "folder");
      if (!vite) return;
      const skin = path.join(root, "src/node_modules/skins/skin");
      await reach("styles/src/site.css", /\.folder /u);
      await fs.writeFile(skin, ".file { color: teal }");
      await reach("styles/src/site.css", /\.file /u);
      await fs.rm(skin);
      await reach("styles/src/site.css", /\.folder /u);
    });
  });
