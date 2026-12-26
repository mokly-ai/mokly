import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

const first = "src/styles/first.css";
const later = "src/styles/later.css";

testViteVersions(
  "each CSS transformer reports the public files that a stylesheet imports",
  async (context, vite) => {
    const colors = "public/assets/colors.css";
    const nested = "public/assets/nested.css";
    const relative = "public/assets/relative.css";
    for (const transformer of ["postcss", "lightningcss"]) {
      const fixture = await lookupFixture(context, vite);
      const requests = {
        stylesheet: async () => {
          const { text, dependencies } = await fixture.transform(first);
          return { text, inputs: dependencies };
        },
        module: async () => {
          const bundle = await fixture.compile();
          return {
            text: (await fixture.render(bundle)).html,
            inputs: {
              ...bundle.compiled.metadataInputs,
              ...Object.fromEntries(
                bundle.modules.map(({ path, digest }) => [path, digest]),
              ),
            },
          };
        },
      };
      await fixture.write(
        "vite.config.ts",
        `export default { css: { transformer: "${transformer}" } };`,
      );
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage("css", 'import css from "./styles/first.css?inline";'),
      );
      await fixture.write(
        first,
        `@import "./later.css"; .text { content: '@import "/assets/text.css"' }`,
      );
      await fixture.write(later, "@import url('/assets/colors.css');");
      await fixture.write("public/assets/text.css", ".unread {}");
      await fixture.write("assets/nested.css", ".source { color: olive }");
      for (const [name, request] of Object.entries(requests)) {
        const label = `${transformer} ${name}`;
        await fixture.write(
          colors,
          `@import '/assets/nested.css'; @import "./relative.css";`,
        );
        await fixture.write(relative, ".relative { color: navy }");
        await fixture.write(nested, ".nested { color: maroon }");
        await fixture.replaceWorker();
        const before = await request();
        assert.match(before.text, /color: maroon/u, label);
        for (const file of [colors, nested, relative])
          assert.equal(
            typeof before.inputs[file],
            "string",
            `${label} ${file}`,
          );
        assert.ok(!Object.hasOwn(before.inputs, "public/assets/text.css"));
        await fixture.write(nested, ".nested { color: purple }");
        assert.match((await request()).text, /color: purple/u, label);
        await fs.rm(path.join(fixture.root, nested));
        await assert.rejects(
          request(),
          { code: "fresh-worker-required" },
          label,
        );
        await fixture.replaceWorker();
        assert.match((await request()).text, /color: olive/u, label);
      }
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "a public file that an earlier request read asks for a fresh worker when it is gone",
  async (context, vite) => {
    const file = "public/colors.css";
    for (const transformer of ["postcss", "lightningcss"]) {
      const fixture = await lookupFixture(context, vite);
      await fixture.write(
        "vite.config.ts",
        `export default { css: { transformer: "${transformer}" } };`,
      );
      await fixture.write("colors.css", ".source { color: teal }");
      await fixture.write(file, ".public { color: maroon }");
      await fixture.write(first, '@import "/colors.css";');
      await fixture.transform(first);
      await fixture.write(first, ".plain { color: navy }");
      await fixture.transform(first);
      await fs.rm(path.join(fixture.root, file));
      await fixture.write(first, '@import "/colors.css";');
      await assert.rejects(
        fixture.transform(first),
        { code: "fresh-worker-required" },
        transformer,
      );
      await fixture.replaceWorker();
      assert.match((await fixture.transform(first)).text, /color: teal/u);
      await fixture.sidecar.call("shutdown");
    }
  },
);

test("the lightningcss transformer reports an empty public file that a Sass file imports", async (context) => {
  const fixture = await lookupFixture(context, "vite");
  const file = "public/assets/empty.css";
  const stylesheet = "src/site.scss";
  await fixture.write(
    "vite.config.ts",
    'export default { css: { transformer: "lightningcss" } };',
  );
  await fixture.write(file, "");
  await fixture.write(
    stylesheet,
    '$name: "empty"; @import url("/assets/#{$name}.css"); .site { color: teal }',
  );
  const { dependencies } = await fixture.transform(stylesheet);
  assert.equal(typeof dependencies[file], "string");
  await fixture.write(file, ".public { color: maroon }");
  assert.match((await fixture.transform(stylesheet)).text, /color: maroon/u);
  await fixture.sidecar.call("shutdown");
});
