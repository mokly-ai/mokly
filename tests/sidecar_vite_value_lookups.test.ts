import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import { testViteVersions } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { installPackage } from "./helpers/installed_package.js";

const page = "src/review.mockup.ts";
const transformers = ["postcss", "lightningcss"];

type Fixture = Awaited<ReturnType<typeof reviewFixture>>;

async function valueFixture(
  context: Parameters<typeof reviewFixture>[0],
  vite: Parameters<typeof reviewFixture>[2],
  transformer: string,
  stylesheet: string,
) {
  const fixture = await reviewFixture(context, "head", vite);
  await fixture.write(
    "vite.config.ts",
    `export default { publicDir: "public", css: { transformer: "${transformer}" } };`,
  );
  await fixture.write("src/site.css", stylesheet);
  await fixture.write(
    page,
    reviewPage("text", 'import text from "./site.css?inline";'),
  );
  return fixture;
}

async function compileValue(fixture: Fixture) {
  const result = await fixture.compile();
  const { html } = await fixture.render(result);
  const entry = result.modules.find((module) => module.path === page);
  return { html, result, reads: entry?.valueImports?.toSorted() };
}

testViteVersions(
  "each CSS transformer records and confines the imports of a stylesheet value",
  async (context, vite) => {
    const outside = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-outside-"));
    context.after(() => fs.rm(outside, { recursive: true, force: true }));
    await fs.writeFile(path.join(outside, "secret.css"), ".secret { top: 0 }");
    for (const transformer of transformers) {
      const fixture = await valueFixture(
        context,
        vite,
        transformer,
        '@import "./imported.css";',
      );
      await fixture.write("src/imported.css", ".imported { color: teal }");
      const { reads } = await compileValue(fixture);
      assert.deepEqual(
        reads,
        ["src/imported.css", "src/site.css"],
        transformer,
      );
      const target = path
        .relative(path.join(fixture.root, "src"), outside)
        .replaceAll("\\", "/");
      await fixture.write("src/site.css", `@import "${target}/secret.css";`);
      await assert.rejects(fixture.compile(), /outside/u, transformer);
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "a new local stylesheet replaces the package stylesheet in a stylesheet value",
  async (context, vite) => {
    for (const transformer of transformers) {
      const fixture = await valueFixture(
        context,
        vite,
        transformer,
        '@import "fixture-palette/theme.css";',
      );
      await installPackage(context, fixture.root, "fixture-palette", {
        "package.json": '{"name":"fixture-palette","version":"1.0.0"}',
        "theme.css": ".palette { color: teal }",
      });
      const first = await compileValue(fixture);
      assert.match(first.html, /color: teal/u, transformer);
      assert.ok(
        Object.hasOwn(
          first.result.compiled.metadataDirectories ?? {},
          "src/fixture-palette",
        ),
      );
      await fixture.write(
        "src/fixture-palette/theme.css",
        ".palette { color: maroon }",
      );
      assert.match((await compileValue(fixture)).html, /color: maroon/u);
      await fixture.sidecar.call("shutdown");
    }
  },
);

testViteVersions(
  "a public stylesheet that a stylesheet value imports is an input of the value",
  async (context, vite) => {
    const fixture = await valueFixture(
      context,
      vite,
      "postcss",
      '@import "/palette.css";',
    );
    for (const color of ["teal", "maroon"]) {
      await fixture.write("public/palette.css", `.palette { color: ${color} }`);
      const { html, reads, result } = await compileValue(fixture);
      assert.match(html, new RegExp(`color: ${color}`, "u"));
      assert.deepEqual(reads, ["public/palette.css", "src/site.css"]);
      assert.equal(
        result.compiled.metadataInputs?.["public/palette.css"],
        undefined,
      );
    }
    await fixture.sidecar.call("shutdown");
  },
);
