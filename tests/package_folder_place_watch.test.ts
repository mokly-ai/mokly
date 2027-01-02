import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const near = "kit/node_modules/script";
const manifest = '{"name":"script","type":"module"}';
const value = (text: string) => `export default ${JSON.stringify(text)};`;
const skin = (name: string) => `.skin { color: ${name} }`;

const card = (tag: string) =>
  component('import value from "../kit/value";', `<${tag}>{value}</${tag}>`);

for (const compiler of ["mokly", "vite"])
  test(`Serve follows a package file that takes the place of a folder with the ${compiler} compiler`, async (context) => {
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig(["kit/site.css"], { compiler }),
      "src/card.mockup.tsx": card("p"),
      "kit/value.ts": 'export { default } from "script/part";',
      "kit/site.css": '@import "script/skin.css";',
      "node_modules/script/package.json": manifest,
      "node_modules/script/part.js": value("far"),
      "node_modules/script/skin.css": skin("teal"),
      [`${near}/package.json`]: manifest,
      [`${near}/part.js/note.txt`]: "",
      [`${near}/skin.css/note.txt`]: "",
    });
    await withSetupWatch(context, root, async ({ publish, reach, write }) => {
      await reach("card/index.mobile.html", /<p>far<\/p>/u);
      await reach("styles/kit/site.css", /teal/u);
      // Serve can build again after its start, so this save comes first.
      await publish(() => write("src/card.mockup.tsx", card("b")));
      const replace = async (file: string, text: string) => {
        await fs.rm(path.join(root, near, file), { recursive: true });
        await write(`${near}/${file}`, text);
      };
      await replace("part.js", value("near"));
      await reach("card/index.mobile.html", /<b>near<\/b>/u);
      await replace("skin.css", skin("navy"));
      await reach("styles/kit/site.css", /navy/u);
    });
  });
