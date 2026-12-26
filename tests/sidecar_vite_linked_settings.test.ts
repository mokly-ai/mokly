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

/** Link a file through `links` links in all, whose first link names `target`. */
async function chain(
  at: (file: string) => string,
  file: string,
  target: string,
  links: number,
) {
  await fs.mkdir(at("links"), { recursive: true });
  let last = target;
  for (let index = 1; index < links; index += 1) {
    await fs.symlink(last, at(`links/${index}`));
    last = `${index}`;
  }
  await fs.symlink(at(`links/${last}`), at(file));
}

testViteVersions(
  "a Vite setup reads a tsconfig.json through 255 links, and no later request keeps it",
  async (context, vite) => {
    if (skip) return context.skip();
    const { at, bundle, page, needsWorker, write, replaceWorker, shutdown } =
      await linkedSettings(context, vite, "helper");
    const reads = async (text: string) => {
      const result = await bundle();
      assert.equal(await page(result), text);
      assert.equal(result.compiled.metadataInputs["tools/tsconfig.json"], null);
      assert.equal(result.compiled.reuseEvidence.uncaptured, undefined);
      await needsWorker();
      await replaceWorker();
    };
    // esbuild reads a path from the real folder of the file, and of its base.
    await write("shared/tools.json", '{"extends":"./base.json"}');
    await write("shared/base.json", mapped("../tools/first.js"));
    await chain(at, "tools/tsconfig.json", "../shared/tools.json", 255);
    await reads("first");
    await write("shared/base.json", mapped("../tools/second.js"));
    await reads("second");
    await shutdown();
  },
);

for (const [name, target, links] of [
  ["through 256 links", "../shared/tools.json", 256],
  [
    "through 50 links and a path below a file",
    "../shared/tools.json/../tools.json",
    50,
  ],
] as const)
  test(
    `a Vite setup skips a tsconfig.json ${name}, as esbuild does`,
    { skip },
    async (context) => {
      const { at, bundle, page, write, shutdown } = await linkedSettings(
        context,
        "vite",
        "helper",
      );
      await write("shared/tools.json", mapped("../tools/second.js"));
      await write("tsconfig.json", mapped("./tools/first.js"));
      await chain(at, "tools/tsconfig.json", target, links);
      for (let request = 0; request < 2; request += 1)
        assert.equal(await page(await bundle()), "first");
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
