import assert from "node:assert/strict";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";

const first = "src/styles/first.css";
const later = "src/styles/later.css";
const publicFile = "subroot/public/assets/colors";

testViteVersions(
  "each CSS transformer selects a public file that is newer than its setup",
  async (context, vite) => {
    for (const transformer of ["postcss", "lightningcss"]) {
      const fixture = await lookupFixture(context, vite);
      await fixture.write(
        "vite.config.ts",
        `export default { root: "subroot", css: { transformer: "${transformer}" } };`,
      );
      await fixture.write(
        "subroot/assets/colors.css",
        ".source { color: teal }",
      );
      for (const file of [first, later])
        await fixture.write(file, '@import "/assets/colors";');
      const source = await fixture.transform(first);
      assert.match(source.text, /color: teal/u, transformer);
      assert.equal(source.metadataInputs[publicFile], null, transformer);

      await fixture.write(publicFile, ".public { color: maroon }");
      for (const file of [first, later])
        await assert.rejects(
          fixture.transform(file),
          { code: "fresh-worker-required" },
          `${transformer} ${file}`,
        );
      await fixture.replaceWorker();
      for (const file of [first, later]) {
        const result = await fixture.transform(file);
        assert.match(result.text, /color: maroon/u, `${transformer} ${file}`);
      }
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "a new import of a bundle selects a public file that is newer than its setup",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    const page = "src/review.mockup.ts";
    await fixture.write("assets/colors.css", ".source { color: teal }");
    await fixture.write("src/value.css", '@import "/assets/colors";');
    await fixture.write(page, reviewPage('"page"'));
    await fixture.compile();
    await fixture.write("public/assets/colors", ".public { color: maroon }");
    await fixture.write(
      page,
      reviewPage("css", 'import css from "./value.css?inline";'),
    );
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
    const { html } = await fixture.render(await fixture.compile());
    assert.match(html, /color: maroon/u);
    await fixture.sidecar.call("shutdown");
  },
);
