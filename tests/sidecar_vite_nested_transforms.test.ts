import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

const helper = "data/helper.js";

/** Two entries, whose modules get the text of a helper through the transform that `hook` requests. */
async function nestedTransformFixture(context: TestContext, hook: string) {
  const fixture = await reviewFixture(context);
  await fixture.write(helper, 'export default "first";');
  await fixture.write(
    "vite.config.ts",
    `const helper = "/@fs/" + import.meta.dirname + "/${helper}";
     const nested = async (hook) =>
       JSON.stringify((await hook.environment.transformRequest(helper)).code);
     let kept;
     export default { plugins: [{ name: "nested", enforce: "pre", ${hook} }] };`,
  );
  for (const [entry, module] of [
    ["review", "kept"],
    ["other", "later"],
  ]) {
    await fixture.write(`src/${module}.js`, 'export default "";');
    await fixture.write(
      `src/${entry}.mockup.ts`,
      reviewPage(
        "text",
        `import text from "./${module}.js"; import "../${helper}";`,
      ),
    );
  }
  const bundle = (entry: string) =>
    fixture.sidecar.call<BundleResult>("bundle", {
      ...fixture.params,
      entryFiles: [`src/${entry}.mockup.ts`],
    });
  const shutdown = () => fixture.sidecar.call("shutdown");
  return { ...fixture, bundle, shutdown };
}

for (const [name, hook] of [
  [
    "a transform hook",
    `async transform(_code, id) {
       if (id.endsWith("/kept.js")) return "export default " + (await nested(this));
     }`,
  ],
  [
    "a resolve hook",
    `async resolveId(source) {
       if (source.endsWith("/kept.js")) return "\\0text:" + (await nested(this));
     },
     load(id) {
       if (id.startsWith("\\0text:")) return "export default " + id.slice(6);
     }`,
  ],
] as const)
  test(`an edit of a file that ${name} transforms and the entry imports needs a fresh worker`, async (context) => {
    const { bundle, write, replaceWorker, shutdown } =
      await nestedTransformFixture(context, hook);
    assert.match(JSON.stringify(await bundle("review")), /first/u);
    await write(helper, 'export default "second";');
    await assert.rejects(bundle("review"), { code: "fresh-worker-required" });
    await replaceWorker();
    assert.doesNotMatch(JSON.stringify(await bundle("review")), /first/u);
    await shutdown();
  });

for (const [name, module, load] of [
  ["another module of the last request loaded", "./later.js", true],
  ["the entry of the last request imported", `../${helper}`, false],
] as const)
  test(`a kept module keeps a transformed file that ${name}`, async (context) => {
    const { bundle, write, shutdown } = await nestedTransformFixture(
      context,
      `async transform(_code, id) {
         if (id.endsWith("/kept.js")) return "export default " + (await nested(this));
         if (${load} && id.endsWith("/later.js")) await this.load({ id: helper.slice(5) });
       }`,
    );
    const imports = (extra: string) =>
      write(
        "src/review.mockup.ts",
        reviewPage("text", `import text from "./kept.js"; ${extra}`),
      );
    await imports(`import "${module}";`);
    await bundle("review");
    await imports("");
    const { compiled } = await bundle("review");
    assert.ok(helper in compiled.metadataInputs);
    await write(helper, 'export default "second";');
    await assert.rejects(bundle("review"), { code: "fresh-worker-required" });
    await shutdown();
  });

test("a request reports a file whose text a plugin kept from an earlier request", async (context) => {
  const { bundle, write, shutdown } = await nestedTransformFixture(
    context,
    `async transform(_code, id) {
       if (/\\/(?:kept|later)\\.js$/.test(id))
         return "export default " + (kept ??= await nested(this));
     }`,
  );
  for (const [entry, module] of [
    ["review", "kept"],
    ["other", "later"],
  ])
    await write(
      `src/${entry}.mockup.ts`,
      reviewPage("text", `import text from "./${module}.js";`),
    );
  await bundle("review");
  const { compiled } = await bundle("other");
  assert.ok(helper in compiled.metadataInputs);
  await shutdown();
});
