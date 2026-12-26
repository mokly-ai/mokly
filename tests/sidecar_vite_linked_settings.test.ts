import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import type { ViteTestPackage } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import {
  component,
  generated,
  stylesheetBuild,
  stylesheetConfig,
} from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";

// Windows needs a permission for a link to a file.
const skip = process.platform === "win32";

const mapped = (file: string) =>
  JSON.stringify({ compilerOptions: { paths: { helper: [file] } } });

/** A setup whose helper file imports `helper`, and a page that shows its text. */
async function linkedSettings(
  context: TestContext,
  vite: ViteTestPackage = "vite",
  helper = "./first.js",
) {
  const fixture = await reviewFixture(context, "head", vite);
  for (const [file, text] of Object.entries({
    "vite.config.ts": `import { text } from "./tools/setup.js";
      export default { define: { __TEXT__: JSON.stringify(text) } };`,
    "tools/setup.ts": `export { default as text } from ${JSON.stringify(helper)};`,
    "tools/first.js": 'export default "first";',
    "tools/second.js": 'export default "second";',
    "src/review.mockup.ts": reviewPage("__TEXT__"),
  }))
    await fixture.write(file, text);
  const bundle = () =>
    fixture.sidecar.call<BundleResult>("bundle", {
      ...fixture.params,
      capture: "serveEdit",
    });
  return {
    write: fixture.write,
    replaceWorker: fixture.replaceWorker,
    shutdown: () => fixture.sidecar.call("shutdown"),
    bundle,
    page: async (result: BundleResult) =>
      /<body>(.*?)<\/body>/.exec(
        JSON.stringify(await fixture.render(result)),
      )?.[1],
    at: (file: string) => path.join(fixture.root, file),
    needsWorker: () =>
      assert.rejects(bundle(), { code: "fresh-worker-required" }),
  };
}

for (const setting of ["tsconfig.json", "jsconfig.json", "tools/tsconfig.json"])
  testViteVersions(
    `a Vite setup skips a link to itself at ${setting}, and a file in its place needs a fresh worker`,
    async (context, vite) => {
      if (skip) return context.skip();
      const { at, bundle, page, needsWorker, write, replaceWorker, shutdown } =
        await linkedSettings(context, vite);
      await fs.symlink(path.basename(setting), at(setting));
      for (let request = 0; request < 2; request += 1) {
        const result = await bundle();
        assert.equal(await page(result), "first");
        assert.equal(result.compiled.metadataInputs[setting], null);
        assert.equal(result.compiled.reuseEvidence.uncaptured, undefined);
      }
      await fs.unlink(at(setting));
      await write(setting, "{}");
      await needsWorker();
      await replaceWorker();
      const { compiled } = await bundle();
      assert.equal(typeof compiled.metadataInputs[setting], "string");
      await shutdown();
    },
  );

testViteVersions(
  "a Vite setup reads a tsconfig.json through 50 links, and an edit of it needs a fresh worker",
  async (context, vite) => {
    if (skip) return context.skip();
    const { at, bundle, page, needsWorker, write, replaceWorker, shutdown } =
      await linkedSettings(context, vite, "helper");
    // esbuild reads a path from the real folder of the file.
    await write("tools/links/end.json", mapped("../first.js"));
    let target = "end.json";
    for (let index = 0; index < 50; index += 1) {
      const next = `link-${index}.json`;
      await fs.symlink(target, at(`tools/links/${next}`));
      target = next;
    }
    await fs.symlink(`links/${target}`, at("tools/tsconfig.json"));
    const result = await bundle();
    assert.equal(await page(result), "first");
    assert.equal(result.compiled.reuseEvidence.uncaptured, undefined);
    await bundle();

    await write("tools/links/end.json", mapped("../second.js"));
    await needsWorker();
    await replaceWorker();
    assert.equal(await page(await bundle()), "second");
    await shutdown();
  },
);

for (const setting of ["tsconfig.json", "jsconfig.json"])
  test(
    `mokly build with Vite skips a link to itself at the root ${setting}`,
    { skip },
    async (context) => {
      const root = await consumer(context, {
        "mokly.config.json": stylesheetConfig([]),
        "vite.config.ts": `import text from "./text.js";
          export default { define: { __TEXT__: JSON.stringify(text) } };`,
        "text.js": 'export default "from the setup";',
        "src/card.mockup.tsx": component("", "<p>{__TEXT__}</p>"),
      });
      await fs.symlink(setting, path.join(root, setting));
      const built = await stylesheetBuild(root);
      assert.equal(built.code, 0, built.stderr);
      assert.match(
        await generated(root, "card/index.mobile.html"),
        /from the setup/u,
      );
    },
  );
