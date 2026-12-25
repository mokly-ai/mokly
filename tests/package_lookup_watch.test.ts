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

for (const compiler of ["mokly", "vite"])
  test(`Serve publishes each nearer install of an imported package with the ${compiler} compiler`, async (context) => {
    const root = await consumer(context, {
      "mokly.config.json": stylesheetConfig([], { compiler }),
      "src/card.mockup.tsx": component(
        'import value from "./parts/deep/value";',
        "<p>{value}</p>",
      ),
      "src/parts/deep/value.ts": 'export { default } from "script";',
      ...script("src/node_modules", "far"),
      ...script("staged/middle", "middle"),
      ...script("staged/near", "near"),
    });
    const install = (staged: string, folder: string) =>
      fs.rename(path.join(root, staged), path.join(root, folder));
    await withSetupWatch(context, root, async ({ publish, read }) => {
      const card = () => read("card/index.mobile.html");
      assert.match(await card(), /<p>far<\/p>/u);
      await publish(() => install("staged/middle", "src/parts/node_modules"));
      assert.match(await card(), /<p>middle<\/p>/u);
      await publish(() =>
        install("staged/near", "src/parts/deep/node_modules"),
      );
      assert.match(await card(), /<p>near<\/p>/u);
    });
  });
