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
    assert.match(html, /url\(\/src\/art\/mark\.png\)/);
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
