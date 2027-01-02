import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { ExpectedWrites } from "../packages/mokly/src/generated/sidecar/ExpectedWrites.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";

const reported = "data/reported.txt";
const loaded = "data/loaded.js";
const loadedText = (value: string) => `export default "${value}";`;
const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");
const unexpected = { files: [] };

/**
 * Two pages and two stylesheets, whose hook gets the text of a helper with
 * `transformRequest`. `read` gives the `text` that the hook of the helper returns.
 */
async function nestedReports(
  context: TestContext,
  read: string,
  text = "await nested(this)",
) {
  const fixture = await reviewFixture(context);
  for (const [file, content] of Object.entries({
    [reported]: "first",
    [loaded]: loadedText("first"),
    "data/helper.js": 'export default "";',
    "vite.config.ts": `import { execFileSync } from "node:child_process";
      import fs from "node:fs";
      const root = import.meta.dirname + "/";
      const reported = root + "${reported}";
      const loaded = root + "${loaded}";
      const nested = async (hook) => /text-[\\w-]+/.exec((await
        hook.environment.transformRequest("/@fs/" + root + "data/helper.js")).code)[0];
      let kept;
      let calls = 0;
      export default { plugins: [{ name: "nested", enforce: "pre",
        async transform(code, id) {
          if (id.endsWith("/helper.js")) {
            let text;
            ${read}
            return 'export default "text-' + text + '";';
          }
          if (/module-\\w+\\.js$/.test(id))
            return "export default " + JSON.stringify(${text});
          if (id.includes(".css"))
            return code + " ." + (${text}) + " { color: red }";
        } }] };`,
    "src/one.css": ".one { color: teal }",
    "src/two.css": ".two { color: teal }",
    "src/module-one.js": "",
    "src/module-two.js": "",
    "src/review.mockup.ts": reviewPage(
      "text",
      'import text from "./module-one.js";',
    ),
    "src/other.mockup.ts": reviewPage(
      "text",
      'import text from "./module-two.js";',
    ),
  }))
    await fixture.write(file, content);
  return {
    ...fixture,
    bundle: (entry = "review", expectedWrites?: ExpectedWrites) =>
      fixture.sidecar.call<BundleResult>("bundle", {
        ...fixture.params,
        entryFiles: [`src/${entry}.mockup.ts`],
        ...(expectedWrites && { expectedWrites }),
      }),
    stylesheet: (name: string, expectedWrites?: ExpectedWrites) =>
      fixture.sidecar.call<ViteCssResult>("transformViteCss", {
        setup: { ...fixture.params, entryFiles: [] },
        stylesheet: `src/${name}.css`,
        file: path.join(fixture.root, `src/${name}.css`),
        ...(expectedWrites && { expectedWrites }),
      }),
    shutdown: () => fixture.sidecar.call("shutdown"),
  };
}

const watched = `text = fs.readFileSync(reported, "utf8"); this.addWatchFile(reported);`;
const methods = [
  ["addWatchFile", watched, reported, "first", "second"],
  [
    "load",
    `await this.load({ id: loaded });
     text = /first|second/.exec(fs.readFileSync(loaded, "utf8"))[0];`,
    loaded,
    loadedText("first"),
    loadedText("second"),
  ],
] as const;

for (const [method, read, file, first, second] of methods) {
  test(`a file that the hook of a nested module gives to this.${method} is an input of the bundle`, async (context) => {
    const { bundle, write, replaceWorker, shutdown } = await nestedReports(
      context,
      read,
    );
    for (let request = 0; request < 2; request += 1) {
      const { compiled } = await bundle();
      assert.match(JSON.stringify(compiled.vite), /text-first/u);
      assert.equal(compiled.metadataInputs[file], digest(first));
    }
    await write(file, second);
    await assert.rejects(bundle(), { code: "fresh-worker-required" });
    await replaceWorker();
    const { compiled } = await bundle();
    assert.match(JSON.stringify(compiled.vite), /text-second/u);
    assert.equal(compiled.metadataInputs[file], digest(second));
    await shutdown();
  });

  for (const kind of ["bundle", "stylesheet"] as const)
    test(`a later ${kind} that uses the kept text of a nested module has its this.${method} file`, async (context) => {
      const { bundle, stylesheet, write, shutdown } = await nestedReports(
        context,
        read,
        "kept ??= await nested(this)",
      );
      const states = async (name: string) =>
        kind === "bundle"
          ? (await bundle(name)).compiled.metadataInputs
          : (await stylesheet(name)).metadataInputs;
      const names =
        kind === "bundle" ? ["review", "other"] : ["one", "two", "one"];
      for (const name of names)
        assert.equal((await states(name))[file], digest(first), name);
      await write(file, second);
      await assert.rejects(states(names[1]!), {
        code: "fresh-worker-required",
      });
      await shutdown();
    });
}

test("a reported file of a nested module is a bundler file input of the source inventory", async (context) => {
  const { bundle, shutdown } = await nestedReports(context, watched);
  const { compiled } = await bundle();
  assert.ok(compiled.vite?.pluginSources?.includes(reported));
  await shutdown();
});

test("a request without nested modules does not report their files", async (context) => {
  const { bundle, stylesheet, shutdown } = await nestedReports(
    context,
    watched,
    `id.includes("one.") ? await nested(this) : "plain"`,
  );
  assert.ok(reported in (await stylesheet("one")).metadataInputs);
  assert.ok(!(reported in (await bundle("other")).compiled.metadataInputs));
  await shutdown();
});

const writeHere =
  'fs.writeFileSync(reported, "write-" + process.pid + "-" + ++calls);';
const writeElsewhere = `execFileSync(process.execPath, ["-e",
  "fs.writeFileSync(process.argv[1], 'write-' + process.pid)", reported]);`;

for (const kind of ["bundle", "stylesheet"] as const) {
  const requests = async (context: TestContext, writer: string) => {
    const fixture = await nestedReports(context, `${watched} ${writer}`);
    return {
      ...fixture,
      request: async (expectedWrites: ExpectedWrites) => {
        if (kind === "stylesheet")
          return fixture.stylesheet("one", expectedWrites);
        const { compiled } = await fixture.bundle("review", expectedWrites);
        const { metadataInputs, vite } = compiled;
        return { metadataInputs, changedLayouts: vite?.changedLayouts };
      },
    };
  };

  test(`a ${kind} does not report a file that the plugin writes after the report, and keeps the worker`, async (context) => {
    const { request, write, shutdown } = await requests(context, writeHere);
    for (let repeat = 0; repeat < 3; repeat += 1) {
      await write("src/module-one.js", `"edit ${repeat}";`);
      const { metadataInputs, changedLayouts } = await request(unexpected);
      if (!repeat) assert.ok(!(reported in metadataInputs));
      assert.equal(changedLayouts, undefined);
    }
    await shutdown();
  });

  test(`a ${kind} does not report a file of a nested module that another process writes each time`, async (context) => {
    const { request, write, replaceWorker, shutdown } = await requests(
      context,
      writeElsewhere,
    );
    const first = await request(unexpected);
    assert.equal(first.metadataInputs[reported], digest("first"));
    assert.ok(first.changedLayouts && reported in first.changedLayouts);
    await assert.rejects(request(unexpected), {
      code: "fresh-worker-required",
    });
    await replaceWorker();
    for (let repeat = 0; repeat < 3; repeat += 1) {
      await write("src/module-one.js", `"edit ${repeat}";`);
      const { metadataInputs } = await request({ files: [reported] });
      assert.ok(!(reported in metadataInputs));
    }
    await shutdown();
  });
}

for (const kind of ["bundle", "stylesheet"] as const)
  test(`a failed ${kind} gives the file that made the hook of a nested module fail`, async (context) => {
    const { bundle, stylesheet, shutdown } = await nestedReports(
      context,
      `${watched} throw new Error("broken " + text);`,
    );
    await assert.rejects(
      kind === "bundle"
        ? bundle("review", unexpected)
        : stylesheet("one", unexpected),
      ({ message, lookups }: Error & { lookups: Record<string, unknown> }) => {
        assert.match(message, /broken first/u);
        assert.equal(typeof lookups[reported], "string");
        return true;
      },
    );
    await shutdown();
  });
