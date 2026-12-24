import assert from "node:assert/strict";
import path from "node:path";

import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

testViteVersions(
  "a reused Vite setup keeps the text of an inline import apart from the delivered stylesheet",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    const stylesheet = "src/site.css";
    await fixture.write(
      stylesheet,
      ".site { background: url(./art/mark.png) }",
    );
    await fixture.write("src/art/mark.png", "png");
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage(
        "text",
        'import "./site.css"; import text from "./site.css?inline";',
      ),
    );
    const first = await fixture.compile();
    const entry = first.modules.find(
      (module) => module.path === "src/review.mockup.ts",
    );
    assert.deepEqual(
      [entry?.imports, entry?.valueImports],
      [[stylesheet], [stylesheet]],
    );
    const { html } = await fixture.render(first);
    assert.match(html, /url\(\.\/art\/mark\.png\)/);
    const delivered = await fixture.sidecar.call<ViteCssResult>(
      "transformViteCss",
      {
        setup: fixture.params,
        stylesheet,
        file: path.join(fixture.root, stylesheet),
      },
    );
    assert.match(delivered.text, /url\(\.\/art\/mark\.png\)/);
    assert.equal((await fixture.render(await fixture.compile())).html, html);
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a lightningcss CSS Module has the same names in its text and its class map",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    const stylesheet = "src/site.module.css";
    await fixture.write(
      "vite.config.ts",
      'export default { css: { transformer: "lightningcss" } };',
    );
    await fixture.write(stylesheet, ".site { color: teal }");
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("text", 'import text from "./site.module.css?inline";'),
    );
    const { html } = await fixture.render(await fixture.compile());
    const { classMap } = await fixture.sidecar.call<ViteCssResult>(
      "transformViteCss",
      {
        setup: fixture.params,
        stylesheet,
        file: path.join(fixture.root, stylesheet),
      },
    );
    assert.match(html, new RegExp(`\\.${classMap.site} `));
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "the text of an inline stylesheet is the same in each checkout folder",
  async (context, vite) => {
    const render = async () => {
      const fixture = await reviewFixture(context, "head", vite);
      await fixture.write("app/art/mark.svg", "<svg/>");
      await fixture.write(
        "vite.config.ts",
        `export default { root: "./app", resolve: { alias: { "@art": ${JSON.stringify(path.join(fixture.root, "app/art"))} } } };`,
      );
      await fixture.write("src/art/mark.png", "png");
      await fixture.write(
        "src/nested/part.css",
        ".part { background: url(../art/mark.png?v=1#a) }",
      );
      await fixture.write(
        "src/site.css",
        '@import "./nested/part.css"; .site { background: url(art/mark.png) } .alias { background: url(@art/mark.svg) }',
      );
      await fixture.write(
        "src/review.mockup.ts",
        reviewPage("text", 'import text from "./site.css?inline";'),
      );
      const { html } = await fixture.render(await fixture.compile());
      await fixture.sidecar.call("shutdown");
      return html;
    };
    const html = await render();
    assert.match(
      html,
      /\.part \{ background: url\(\.\/art\/mark\.png\?v=1#a\)/,
    );
    assert.match(html, /\.site \{ background: url\(\.\/art\/mark\.png\)/);
    assert.match(
      html,
      /\.alias \{ background: url\(\.\.\/app\/art\/mark\.svg\)/,
    );
    assert.equal(await render(), html);
  },
);

testViteVersions(
  "an edit to a file that a stylesheet value holds keeps the Vite setup and moves only the module that imports the value",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    await fixture.write(
      "vite.config.ts",
      `export default { plugins: [{ name: "suffix", transform: { order: "post", handler(code, id) {
        if (id.endsWith("/site.module.css?inline")) return 'import suffix from "/src/suffix.js"; ' + code.replace("export default", "const css =") + '; export default css + suffix;';
      } } }] };`,
    );
    await fixture.write("src/suffix.js", 'export default "suffix";');
    await fixture.write("src/imported.css", ".imported { color: teal }");
    await fixture.write("src/composed.css", ".composed { color: teal }");
    await fixture.write(
      "src/site.module.css",
      '@import "./imported.css"; .site { composes: composed from "./composed.css"; }',
    );
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("text", 'import text from "./site.module.css?inline";'),
    );
    const reads = ["src/imported.css", "src/composed.css"];
    for (const color of ["teal", "maroon"]) {
      for (const file of reads)
        await fixture.write(
          file,
          `.${path.basename(file, ".css")} { color: ${color} }`,
        );
      const result = await fixture.compile();
      const entry = result.modules.find(
        (module) => module.path === "src/review.mockup.ts",
      );
      assert.deepEqual(entry?.imports, ["src/suffix.js"]);
      const value = result.modules.find(
        (module) => module.path === "src/site.module.css",
      );
      assert.deepEqual(value?.imports, []);
      assert.deepEqual(entry?.valueImports?.toSorted(), [
        "src/composed.css",
        "src/imported.css",
        "src/site.module.css",
      ]);
      const paths = result.modules.map((module) => module.path);
      for (const file of reads) {
        assert.ok(paths.includes(file));
        assert.equal(result.compiled.metadataInputs?.[file], undefined);
      }
      const { html } = await fixture.render(result);
      assert.equal(html.split(`color: ${color}`).length, 3, html);
      assert.match(html, /suffix/);
    }
    await fixture.sidecar.call("shutdown");
  },
);
