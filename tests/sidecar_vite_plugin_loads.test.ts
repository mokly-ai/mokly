import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

test("Vite keeps reports from nested JavaScript loads that return no code", async (context) => {
  const fixture = await nestedReportsFixture(context, "src/review.mockup.ts");
  await fixture.write("src/review.mockup.ts", reviewPage('"page"'));
  const bundle = await fixture.compile();
  assert.equal(
    bundle.compiled.metadataInputs["data/helper-input.txt"],
    createHash("sha256").update("helper input").digest("hex"),
  );
  assert.equal(
    bundle.compiled.metadataInputs["data/copy.txt"],
    createHash("sha256").update("before").digest("hex"),
  );
  await fixture.write("data/copy.txt", "after");
  await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
  await fixture.sidecar.call("shutdown");
});

test("Vite keeps reports from nested loads as inline stylesheet dependencies", async (context) => {
  const stylesheet = "styles/site.css";
  const fixture = await nestedReportsFixture(context, `${stylesheet}?inline`);
  await fixture.write(stylesheet, ".site { color: teal }");
  const result = await fixture.sidecar.call<ViteCssResult>("transformViteCss", {
    setup: { ...fixture.params, entryFiles: [] },
    stylesheet,
    file: path.join(fixture.root, stylesheet),
  });
  assert.equal(
    result.dependencies["data/copy.txt"],
    createHash("sha256").update("before").digest("hex"),
  );
  assert.equal(result.importedBy["data/copy.txt"], undefined);
  await fixture.sidecar.call("shutdown");
});

for (const [name, hook] of [
  [
    "Vite keeps resolveId reports as inputs of the importer",
    '{ order: "pre", handler }',
  ],
  [
    "Vite keeps ordinary resolveId reports as inputs of the importer",
    "handler",
  ],
] as const) {
  test(name, async (context) => {
    const fixture = await reviewFixture(context);
    await fixture.write("data/resolve.txt", "before");
    await fixture.write("src/value.js", 'export default "page";');
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage("value", 'import value from "./value.js";'),
    );
    await fixture.write(
      "vite.config.ts",
      `import { resolve } from "node:path";
       function handler(source, importer) {
         if (source === "./value.js" && importer?.endsWith("/review.mockup.ts"))
           this.addWatchFile(resolve(import.meta.dirname, "data/resolve.txt"));
       }
       export default { plugins: [{ name: "resolve-report", enforce: "pre", resolveId: ${hook} }] };`,
    );
    const bundle = await fixture.compile();
    assert.equal(
      bundle.compiled.metadataInputs["data/resolve.txt"],
      createHash("sha256").update("before").digest("hex"),
    );
    await fixture.write("data/resolve.txt", "after");
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.sidecar.call("shutdown");
  });
}

const helper = "data/helper.js";

/** Two entries, whose modules get the text of a helper through the transform that `hook` requests. */
async function nestedTransformFixture(context: TestContext, hook: string) {
  const fixture = await reviewFixture(context);
  await fixture.write(helper, 'export default "first";');
  await fixture.write(
    "vite.config.ts",
    `const nested = async (hook, id) =>
       JSON.stringify((await hook.environment.transformRequest("/@fs/" + id)).code);
     const helper = import.meta.dirname + "/${helper}";
     export default { plugins: [{ name: "nested", enforce: "pre", ${hook} }] };`,
  );
  for (const [entry, module] of [
    ["review", "kept"],
    ["other", "later"],
    ["plain", "none"],
  ]) {
    await fixture.write(`src/${module}.js`, 'export default "";');
    await fixture.write(
      `src/${entry}.mockup.ts`,
      reviewPage("text", `import text from "./${module}.js";`),
    );
  }
  const bundle = (entry: string) =>
    fixture.sidecar.call<BundleResult>("bundle", {
      ...fixture.params,
      entryFiles: [`src/${entry}.mockup.ts`],
    });
  return { ...fixture, bundle };
}

const reports = ({ compiled }: BundleResult) =>
  helper in compiled.metadataInputs;

for (const [name, hook] of [
  [
    "transform",
    `async transform(_code, id) {
       if (/\\/(?:kept|later)\\.js$/.test(id))
         return "export default " + (await nested(this, helper));
     }`,
  ],
  [
    "resolveId",
    `async resolveId(source) {
       if (/\\/(?:kept|later)\\.js$/.test(source))
         return "\\0text:" + (await nested(this, helper));
     },
     load(id) {
       if (id.startsWith("\\0text:")) return "export default " + id.slice(6);
     }`,
  ],
] as const)
  test(`a file that a ${name} hook transforms is an input only of the requests that use its module`, async (context) => {
    const { bundle, write, sidecar } = await nestedTransformFixture(
      context,
      hook,
    );
    assert.equal(reports(await bundle("review")), true);
    assert.equal(reports(await bundle("plain")), false);
    assert.equal(reports(await bundle("other")), true);
    await write(
      "src/other.mockup.ts",
      reviewPage('text + "edited"', 'import text from "./later.js";'),
    );
    assert.equal(reports(await bundle("other")), true);
    await write(helper, 'export default "second";');
    await assert.rejects(bundle("other"), { code: "fresh-worker-required" });
    await sidecar.call("shutdown");
  });

test("a kept Vite module takes the new text of a helper that the entry also imports", async (context) => {
  const { bundle, write, sidecar } = await nestedTransformFixture(
    context,
    `async transform(_code, id) {
       if (id.endsWith("/kept.js"))
         return "export default " + (await nested(this, helper));
     }`,
  );
  await write(
    "src/review.mockup.ts",
    reviewPage(
      "text + helper",
      'import text from "./kept.js"; import helper from "../data/helper.js";',
    ),
  );
  const kept = async () => {
    const { compiled } = await bundle("review");
    const module = compiled.vite?.modules.find(({ url }) =>
      url.endsWith("/kept.js"),
    );
    assert.ok(module && "code" in module.result);
    return module.result.code;
  };
  assert.match(await kept(), /first/u);
  await write(helper, 'export default "second";');
  assert.match(await kept(), /second/u);
  await sidecar.call("shutdown");
});

async function nestedReportsFixture(context: TestContext, importer: string) {
  const fixture = await reviewFixture(context);
  await fixture.write("data/helper.js", "export {};");
  await fixture.write("data/helper-input.txt", "helper input");
  await fixture.write("data/copy.txt", "before");
  await fixture.write(
    "vite.config.ts",
    `import { resolve } from "node:path";
     const helper = resolve(import.meta.dirname, "data/helper.js");
     const leaf = "\\0watch-only";
     export default { plugins: [{ name: "nested-load-reports",
       resolveId(source) { if (source === leaf) return leaf; },
       async load(id) {
         if (id === helper) {
           await this.load({ id: leaf });
           return "export {};";
         }
         if (id === leaf)
           this.addWatchFile(resolve(import.meta.dirname, "data/copy.txt"));
       },
       async transform(_code, id) {
         if (id === helper)
           this.addWatchFile(resolve(import.meta.dirname, "data/helper-input.txt"));
         if (id.endsWith(${JSON.stringify(`/${importer}`)})) await this.load({ id: helper });
       },
     }] };`,
  );
  return fixture;
}
