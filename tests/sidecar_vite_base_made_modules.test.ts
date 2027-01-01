import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { link, write } from "./helpers/native_resolution.js";

for (const [name, extension, text, load] of [
  [
    "requires",
    "cjs",
    'module.exports = require("./made-inner.cjs");',
    "require(file)",
  ],
  [
    "imports",
    "mjs",
    'export { default } from "./made-inner.cjs";',
    "(await import(pathToFileURL(file).href)).default",
  ],
] as const)
  test(`a Vite base renders a page whose installed package makes a module in the working tree, ${name} and removes it`, async (context) => {
    const fixture = await reviewFixture(context, "base");
    const [head] = fixture.params.repositoryRoots;
    assert.ok(head);
    const modules = path.join(head, "node_modules");
    await fs.unlink(modules);
    for (const name of ["vite", "react", "react-dom"])
      await link(path.resolve("node_modules", name), path.join(modules, name));
    await write(
      path.join(modules, "maker/package.json"),
      '{ "name": "maker", "type": "module", "exports": "./index.js" }',
    );
    await write(
      path.join(modules, "maker/index.js"),
      `import fs from "node:fs";
      import { createRequire } from "node:module";
      import { pathToFileURL } from "node:url";
      const require = createRequire(import.meta.url);
      const file = import.meta.dirname + "/../../made-" + process.hrtime.bigint() + ".${extension}";
      const inner = import.meta.dirname + "/../../made-inner.cjs";
      fs.writeFileSync(inner, 'module.exports = "navy";');
      fs.writeFileSync(file, ${JSON.stringify(text)});
      export const color = ${load};
      fs.rmSync(file);
      fs.rmSync(inner);`,
    );
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("color", 'import { color } from "maker";'),
    );
    const { html } = await fixture.render(await fixture.compile());
    await fixture.sidecar.call("shutdown");
    assert.match(html, /<body>navy<\/body>/u);
  });

test("a PostCSS config of a Vite base loads another config with Vite", async (context) => {
  const fixture = await reviewFixture(context, "base");
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write("tools/theme.ts", "export default { plugins: [] };");
  await fixture.write(
    "postcss.config.mjs",
    `import { loadConfigFromFile } from "vite";
    const file = import.meta.dirname + "/tools/theme.ts";
    const { config } = await loadConfigFromFile({ command: "build", mode: "test" }, file);
    await new Promise((resolve) => setTimeout(resolve, 50));
    export default config;`,
  );
  const { compiled } = await fixture.compile();
  await fixture.sidecar.call("shutdown");
  assert.deepEqual(
    Object.keys(compiled.metadataInputs).filter((file) =>
      file.includes("timestamp"),
    ),
    [],
  );
});
