import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import {
  component,
  htmlScreen,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const modulePackage = "installed/node_modules/module-only";
const stylePackage = "styles/node_modules/palette";
const stylesheet = "styles/styles/site.css";

const moduleManifest = (main: string) =>
  JSON.stringify({ name: "module-only", type: "module", main: `./${main}.js` });
const styleManifest = (color: string) =>
  JSON.stringify({ name: "palette", exports: { "./theme": `./${color}.css` } });

function catalogue(files: Record<string, string>) {
  return {
    "mokly.config.json": stylesheetConfig(["styles/site.css"], {
      moduleResolution: { packageRoots: ["installed"] },
    }),
    "vite.config.ts": `import { appendFileSync } from "node:fs";
      export default { plugins: [{ name: "log", enforce: "pre", transform(_code, id) {
        if (id.endsWith("/styles/site.css?inline"))
          appendFileSync(new URL("./transforms.log", import.meta.url), "site\\n");
      } }] };`,
    "transforms.log": "",
    "installed/package.json": "{}",
    [`${modulePackage}/package.json`]: moduleManifest("one"),
    [`${modulePackage}/one.js`]: 'export default "one";',
    [`${modulePackage}/two.js`]: 'export default "two";',
    [`${stylePackage}/package.json`]: styleManifest("teal"),
    [`${stylePackage}/teal.css`]: ".palette { color: teal }",
    [`${stylePackage}/maroon.css`]: ".palette { color: maroon }",
    "styles/site.css": '@import "palette/theme";',
    ...files,
  };
}

test("Serve compiles a stylesheet again for its own lookups only", async (context) => {
  const root = await consumer(
    context,
    catalogue({
      "src/card.mockup.tsx": component(
        'import value from "module-only";',
        "<p>{value}</p>",
      ),
    }),
  );
  const transforms = () =>
    fs.readFile(path.join(root, "transforms.log"), "utf8");
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    const card = () => read("card/index.mobile.html");
    assert.match(await card(), /<p>one<\/p>/u);
    assert.match(await read(stylesheet), /color:\s*teal/u);
    const started = await transforms();
    await write("styles/notes.txt", "unrelated");
    await publish(() =>
      write(`${modulePackage}/package.json`, moduleManifest("two")),
    );
    assert.match(await card(), /<p>two<\/p>/u);
    assert.equal(await transforms(), started);
    await publish(() =>
      write(`${stylePackage}/package.json`, styleManifest("maroon")),
    );
    assert.match(await read(stylesheet), /color:\s*maroon/u);
    await publish(() =>
      write("styles/palette/theme.css", ".local { color: navy }"),
    );
    assert.match(await read(stylesheet), /color:\s*navy/u);
  });
});

test("Serve publishes a new local stylesheet of a catalogue without JavaScript", async (context) => {
  const root = await consumer(
    context,
    catalogue({ "src/home.screen.html": htmlScreen }),
  );
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    assert.match(await read(stylesheet), /color:\s*teal/u);
    await publish(() =>
      write("styles/palette/theme.css", ".local { color: navy }"),
    );
    assert.match(await read(stylesheet), /color:\s*navy/u);
  });
});

test("Serve publishes a new public stylesheet that wins over a source file", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig(["styles/site.css"]),
    "vite.config.ts": 'export default { root: "subroot" };',
    "subroot/assets/colors.css": ".source { color: teal }",
    "styles/site.css": '@import "/assets/colors";',
    "src/home.screen.html": htmlScreen,
  });
  await withSetupWatch(context, root, async ({ publish, read, write }) => {
    assert.match(await read(stylesheet), /color:\s*teal/u);
    await publish(() =>
      write("subroot/public/assets/colors", ".public { color: maroon }"),
    );
    assert.match(await read(stylesheet), /color:\s*maroon/u);
  });
});

for (const transformer of ["postcss", "lightningcss"])
  test(`Serve publishes each change of a public stylesheet with ${transformer}`, async (context) => {
    const file = "public/assets/colors.css";
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig(["styles/site.css"]),
      "vite.config.ts": `export default { css: { transformer: "${transformer}" } };`,
      "assets/colors.css": ".source { color: teal }",
      [file]: ".public { color: maroon }",
      "styles/site.css": '@import "/assets/colors.css";',
      "src/home.screen.html": htmlScreen,
    });
    await withSetupWatch(context, root, async (watch) => {
      const { publish, read, remove, write } = watch;
      assert.match(await read(stylesheet), /color:\s*maroon/u);
      await publish(() => write(file, ".public { color: purple }"));
      assert.match(await read(stylesheet), /color:\s*purple/u);
      await publish(() => remove(file));
      assert.match(await read(stylesheet), /color:\s*teal/u);
      await publish(() =>
        write(
          "styles/site.css",
          '@import "/assets/colors.css"; .site { color: navy }',
        ),
      );
      assert.match(await read(stylesheet), /color:\s*navy/u);
    });
  });
