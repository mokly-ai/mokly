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

const mapped = (...files: string[]) =>
  JSON.stringify({ compilerOptions: { paths: { helper: files } } });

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

for (const [candidate, text, shown] of [
  [
    "vite.config.js",
    "export default { define: { __TEXT__: JSON.stringify('config') } };",
    "config",
  ],
  [".env", "VITE_TEXT=env", "env"],
] as const)
  testViteVersions(
    `a Vite setup takes the next candidate for a link to itself at ${candidate}, and a file in its place needs a fresh worker`,
    async (context, vite) => {
      if (skip) return context.skip();
      const { at, bundle, page, needsWorker, write, replaceWorker, shutdown } =
        await linkedSettings(context, vite);
      await write(
        "src/review.mockup.ts",
        reviewPage("import.meta.env.VITE_TEXT ?? __TEXT__"),
      );
      await fs.symlink(candidate, at(candidate));
      for (let request = 0; request < 2; request += 1)
        assert.equal(await page(await bundle()), "first");
      await fs.unlink(at(candidate));
      await write(candidate, text);
      await needsWorker();
      await replaceWorker();
      assert.equal(await page(await bundle()), shown);
      await shutdown();
    },
  );

for (const candidate of ["vite.config.js", ".env"])
  test(
    `a Vite setup does not skip a ${candidate} behind more links than the system follows`,
    { skip },
    async (context) => {
      const { at, bundle, write, shutdown } = await linkedSettings(context);
      await write("links/0", "");
      for (let index = 1; index <= 50; index += 1)
        await fs.symlink(`${index - 1}`, at(`links/${index}`));
      await fs.symlink("links/50", at(candidate));
      await assert.rejects(bundle(), /ELOOP/u);
      await shutdown();
    },
  );

test(
  "a Vite setup beside a looped tsconfig.json sees a new file that takes over a mapped import",
  { skip },
  async (context) => {
    const { at, bundle, page, needsWorker, write, replaceWorker, shutdown } =
      await linkedSettings(context, "vite", "helper");
    await write("tsconfig.json", mapped("./preferred", "./tools/first.js"));
    await fs.symlink("tsconfig.json", at("tools/tsconfig.json"));
    assert.equal(await page(await bundle()), "first");
    await write("preferred/index.js", 'export default "preferred";');
    await needsWorker();
    await replaceWorker();
    assert.equal(await page(await bundle()), "preferred");
    await shutdown();
  },
);

test(
  "a Vite setup does not skip a tsconfig.json behind more links than the system follows",
  { skip },
  async (context) => {
    const { at, bundle, write, shutdown } = await linkedSettings(context);
    await write("links/0", mapped("../tools/first.js"));
    for (let index = 1; index <= 50; index += 1)
      await fs.symlink(`${index - 1}`, at(`links/${index}`));
    await fs.symlink("../links/50", at("tools/tsconfig.json"));
    await assert.rejects(bundle(), /ELOOP.*tools\/tsconfig\.json/u);
    await shutdown();
  },
);

for (const setting of [
  "tsconfig.json",
  "jsconfig.json",
  "vite.config.js",
  ".env",
])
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
