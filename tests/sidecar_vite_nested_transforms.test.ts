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
    `import fs from "node:fs";
     const nested = async (hook, id) =>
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

test("a kept Vite module rejects a helper that another module changes in the same request", async (context) => {
  const { bundle, write, sidecar } = await nestedTransformFixture(
    context,
    `async transform(_code, id) {
       if (id.endsWith("/later.js"))
         fs.writeFileSync(helper, 'export default "second";');
       if (/\\/(?:kept|later)\\.js$/.test(id))
         return "export default " + (await nested(this, helper + "?" + id.slice(-7, -3)));
     }`,
  );
  await bundle("review");
  await write(
    "src/review.mockup.ts",
    reviewPage(
      "later + text",
      'import later from "./later.js"; import text from "./kept.js";',
    ),
  );
  await assert.rejects(bundle("review"), /changed during Vite compilation/u);
  await sidecar.call("shutdown");
});

test("a nested transform that fails to resolve calls the plugin one time", async (context) => {
  const { bundle, sidecar } = await nestedTransformFixture(
    context,
    `resolveId(source) {
       if (source !== "/missing.js") return;
       globalThis.resolves = (globalThis.resolves ?? 0) + 1;
       throw new Error("missing");
     },
     async transform(_code, id) {
       if (!id.endsWith("/kept.js")) return;
       await this.environment.transformRequest("/missing.js").catch(() => {});
       return \`export default "resolves \${globalThis.resolves}";\`;
     }`,
  );
  assert.match(JSON.stringify(await bundle("review")), /resolves 1/u);
  await sidecar.call("shutdown");
});

for (const [name, hook] of [
  [
    "that selected a cached module",
    `async resolveId(source) {
       if (source === "/selected.js")
         return "\\0" + (/first|second/.exec(await nested(this, helper))[0]);
     },
     load(id) {
       if (/^\\0(?:first|second)$/.test(id)) return "export default 1;";
     },
     async transform(_code, id) {
       if (/\\/(?:kept|later)\\.js$/.test(id))
         await this.environment.transformRequest("/selected.js");
     }`,
  ],
  [
    "of one of two loads of a module at the same time",
    `resolveId(source) {
       if (/^\\/(?:one|two)\\.js$/.test(source)) return import.meta.dirname + "/data/both.js";
     },
     async load(id) {
       if (!id.endsWith("/both.js")) return;
       const loads = (globalThis.loads ??= []);
       const last = loads.length === 1;
       await new Promise((resolve) => {
         loads.push(resolve);
         if (last) for (const ready of loads) ready();
       });
       return "export default " + (await nested(this, last ? helper + "?last" : import.meta.dirname + "/data/other.js"));
     },
     async transform(_code, id) {
       if (/\\/(?:kept|later)\\.js$/.test(id))
         await Promise.all(["/one.js", "/two.js"].map((url) => this.environment.transformRequest(url)));
     }`,
  ],
  [
    "behind the plugin loads of two loads at the same time",
    `resolveId(source) {
       if (/^\\/(?:one|two)\\.js$/.test(source)) return import.meta.dirname + "/data/both.js";
     },
     async load(id) {
       if (/\\/data\\/(?:first|last)\\.js$/.test(id))
         return "export default " + (await nested(this, helper));
       if (!id.endsWith("/both.js")) return;
       const loads = (globalThis.loads ??= []);
       const last = loads.length === 1;
       await new Promise((resolve) => {
         loads.push(resolve);
         if (last) for (const ready of loads) ready();
       });
       const child = import.meta.dirname + "/data/" + (last ? "last" : "first") + ".js";
       await this.load({ id: child });
       return "export default 1;";
     },
     async transform(_code, id) {
       if (/\\/(?:kept|later)\\.js$/.test(id))
         await Promise.all(["/one.js", "/two.js"].map((url) => this.environment.transformRequest(url)));
     }`,
  ],
] as const)
  test(`a kept Vite worker keeps the helper ${name}`, async (context) => {
    const { bundle, write, sidecar } = await nestedTransformFixture(
      context,
      hook,
    );
    for (const name of ["both", "other", "first", "last"])
      await write(`data/${name}.js`, 'export default "";');
    assert.equal(reports(await bundle("review")), true);
    assert.equal(reports(await bundle("other")), true);
    await write(helper, 'export default "second";');
    await assert.rejects(bundle("other"), { code: "fresh-worker-required" });
    await sidecar.call("shutdown");
  });

test("an edit of a helper that selects a module and that the entry imports compiles", async (context) => {
  const { bundle, write, sidecar } = await nestedTransformFixture(
    context,
    `async resolveId(source) {
       if (source !== "/selected.js") return;
       await nested(this, helper);
       return "\\0selected";
     },
     load(id) {
       if (id === "\\0selected") return "export default 1;";
     },
     async transform(_code, id) {
       if (id.endsWith("/kept.js"))
         await this.environment.transformRequest("/selected.js");
     }`,
  );
  await write(
    "src/review.mockup.ts",
    reviewPage(
      "text + helper",
      'import text from "./kept.js"; import helper from "../data/helper.js";',
    ),
  );
  await bundle("review");
  await bundle("review");
  await write(helper, 'export default "second";');
  assert.match(JSON.stringify(await bundle("review")), /second/u);
  await sidecar.call("shutdown");
});
