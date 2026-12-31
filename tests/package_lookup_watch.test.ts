import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { withSetupWatch } from "./fixtures/vite_setup_watch.js";
import { component, stylesheetConfig } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

const script = (folder: string, copy: string) => ({
  [`${folder}/script/package.json`]:
    '{"name":"script","type":"module","exports":"./index.js"}',
  [`${folder}/script/index.js`]: `export default ${JSON.stringify(copy)};`,
});

const layouts = {
  "an imported package": script("src/node_modules", "far"),
  "a package with an entry outside its folder": {
    "src/node_modules/script/package.json":
      '{"name":"script","main":"../../shared/far.mjs"}',
    "src/shared/far.mjs": 'export default "far";',
  },
};

const card = component(
  'import value from "./parts/deep/value";',
  "<p>{value}</p>",
);
const value = {
  "src/parts/deep/value.ts": 'export { default } from "script";',
};

for (const compiler of ["mokly", "vite"])
  for (const [layout, far] of Object.entries(layouts))
    test(`Serve publishes each nearer install of ${layout} with the ${compiler} compiler`, async (context) => {
      const root = await consumer(context, {
        "mokly.config.json": stylesheetConfig([], { compiler }),
        "src/card.mockup.tsx": card,
        ...value,
        ...far,
        ...script("staged/middle", "middle"),
        ...script("staged/near", "near"),
      });
      const install = (staged: string, folder: string) =>
        fs.rename(path.join(root, staged), path.join(root, folder));
      await withSetupWatch(context, root, async ({ publish, read }) => {
        const page = () => read("card/index.mobile.html");
        assert.match(await page(), /<p>far<\/p>/u);
        await publish(() => install("staged/middle", "src/parts/node_modules"));
        assert.match(await page(), /<p>middle<\/p>/u);
        await publish(() =>
          install("staged/near", "src/parts/deep/node_modules"),
        );
        assert.match(await page(), /<p>near<\/p>/u);
      });
    });

test("Serve publishes an install behind a copy that esbuild passes", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": card,
    ...value,
    ...layouts["a package with an entry outside its folder"],
    "src/parts/deep/node_modules/script/package.json":
      '{"name":"script","main":"./absent.js"}',
    ...script("staged", "middle"),
  });
  await withSetupWatch(context, root, async ({ reach }) => {
    await reach("card/index.mobile.html", /<p>far<\/p>/u);
    await fs.rename(
      path.join(root, "staged"),
      path.join(root, "src/parts/node_modules"),
    );
    await reach("card/index.mobile.html", /<p>middle<\/p>/u);
  });
});

test("Serve returns to a file of a nearer package with the mokly compiler", async (context) => {
  const near = "src/parts/deep/node_modules/script";
  const manifest = '{"name":"script","type":"module"}';
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([], { compiler: "mokly" }),
    "src/card.mockup.tsx": card,
    "src/parts/deep/value.ts": 'export { default } from "script/dist/part.js";',
    "src/node_modules/script/package.json": manifest,
    "src/node_modules/script/dist/part.js": 'export default "far";',
    [`${near}/package.json`]: manifest,
    [`${near}/dist/part.js`]: 'export default "near";',
  });
  await withSetupWatch(context, root, async ({ reach, write }) => {
    const page = "card/index.mobile.html";
    await reach(page, /<p>near<\/p>/u);
    await fs.rm(path.join(root, near, "dist"), { recursive: true });
    await reach(page, /<p>far<\/p>/u);
    await write(`${near}/dist/part.js`, 'export default "near again";');
    await reach(page, /<p>near again<\/p>/u);
  });
});

test("Serve publishes a nearer install that lands while Vite compiles", async (context) => {
  const root = await consumer(context, {
    "mokly.config.json": stylesheetConfig([]),
    "vite.config.ts": `import fs from "node:fs";
const at = (file) => new URL(file, import.meta.url);
export default { ssr: { noExternal: true }, plugins: [{ name: "installer", load(id) {
  if (id.endsWith("/script/index.js") && fs.existsSync(at("./staged/near")))
    fs.renameSync(at("./staged/near"), at("./src/parts/deep/node_modules"));
} }] };`,
    "src/card.mockup.tsx": component("", "<p>first</p>"),
    ...value,
    ...script("src/node_modules", "far"),
    ...script("staged/near", "near"),
  });
  await withSetupWatch(context, root, async ({ reach, write }) => {
    await reach("card/index.mobile.html", /<p>first<\/p>/u);
    await write("src/card.mockup.tsx", card);
    await reach("card/index.mobile.html", /<p>near<\/p>/u);
  });
});
