import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

const helper = "data/helper.js";
const site = "src/site.css";
const helperText = (value: string) => `export default "text-${value}";`;

/**
 * Two stylesheets and a module, whose hook gets the text of a helper with
 * `transformRequest`. `hook` gives the `text` that the hook adds to a stylesheet.
 */
async function nestedStylesheets(
  context: TestContext,
  hook = "text = await nested();",
) {
  const fixture = await reviewFixture(context);
  for (const [file, text] of Object.entries({
    [helper]: helperText("first"),
    "vite.config.ts": `import fs from "node:fs";
      const helper = import.meta.dirname + "/${helper}";
      let kept;
      let calls = 0;
      export default { plugins: [{ name: "nested", enforce: "pre",
        async transform(code, id) {
          const nested = async () => /text-[\\w-]+/.exec(
            (await this.environment.transformRequest("/@fs/" + helper)).code)[0];
          let text;
          if (id.endsWith("/module.js"))
            return "export default " + JSON.stringify(await nested());
          if (!id.includes(".css")) return;
          ${hook}
          return code + " ." + text + " { color: red }";
        } }] };`,
    [site]: ".site { color: teal }",
    "src/other.css": ".other { color: teal }",
    "src/module.js": 'export default "";',
    "src/review.mockup.ts": reviewPage(
      "text",
      'import text from "./module.js";',
    ),
  }))
    await fixture.write(file, text);
  return {
    write: fixture.write,
    replaceWorker: fixture.replaceWorker,
    bundle: () => fixture.sidecar.call<BundleResult>("bundle", fixture.params),
    transform: (file = site) =>
      fixture.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: { ...fixture.params, entryFiles: [] },
        stylesheet: file,
        file: path.join(fixture.root, file),
      }),
    shutdown: () => fixture.sidecar.call("shutdown"),
  };
}

test("an edit of a file that a stylesheet hook transforms needs a fresh worker", async (context) => {
  const { transform, write, replaceWorker, shutdown } =
    await nestedStylesheets(context);
  const first = await transform();
  assert.match(first.text, /text-first/u);
  await write(site, ".site { color: navy }");
  const second = await transform();
  assert.equal(second.metadataInputs[helper], first.metadataInputs[helper]);
  assert.equal(typeof second.metadataInputs[helper], "string");
  await write(helper, helperText("second"));
  await assert.rejects(transform(), { code: "fresh-worker-required" });
  await replaceWorker();
  assert.match((await transform()).text, /text-second/u);
  await shutdown();
});

for (const [name, hook, prepare] of [
  ["another stylesheet transformed first", undefined, "stylesheet"],
  ["a module transformed first", undefined, "bundle"],
  [
    "the plugin kept from an earlier request",
    "text = kept ??= await nested();",
    "same stylesheet",
  ],
  [
    "the plugin kept from the request of another stylesheet",
    "text = kept ??= await nested();",
    "stylesheet",
  ],
] as const)
  test(`a stylesheet request reports the file of a nested transform that ${name}`, async (context) => {
    const { bundle, transform, write, shutdown } = await nestedStylesheets(
      context,
      hook,
    );
    if (prepare === "bundle") await bundle();
    else await transform(prepare === "stylesheet" ? "src/other.css" : site);
    const { metadataInputs, text } = await transform();
    assert.match(text, /text-first/u);
    assert.equal(typeof metadataInputs[helper], "string");
    await write(helper, helperText("second"));
    await assert.rejects(transform(), { code: "fresh-worker-required" });
    await shutdown();
  });

const writer = `fs.writeFileSync(helper, 'export default "text-' + ++calls + '";');
  text = await nested();`;

test("a stylesheet request does not report a kept helper that its hook writes, and keeps the worker", async (context) => {
  const { transform, shutdown } = await nestedStylesheets(context, writer);
  assert.match((await transform()).text, /text-1/u);
  for (let request = 0; request < 2; request += 1)
    assert.ok(!(helper in (await transform()).metadataInputs));
  await shutdown();
});

test("two stylesheets whose hooks write one helper keep the worker", async (context) => {
  const { transform, shutdown } = await nestedStylesheets(context, writer);
  for (const file of [site, "src/other.css", site, site, "src/other.css"])
    assert.match((await transform(file)).text, /text-1/u);
  await shutdown();
});
