import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import { rejectSetupEdit, setupGate } from "./fixtures/vite_setup_gate.js";

testViteVersions(
  "a file that changes the result of a config lookup replaces the setup",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    const { root, write } = fixture;
    await write("src/review.mockup.ts", reviewPage("__COPY__"));
    await write(
      "tsconfig.json",
      '{"compilerOptions":{"paths":{"settings":["./later/settings.ts","./fallback.ts"]}}}',
    );
    await write("fallback.ts", 'export default "fallback";');
    await write("shared/copy.mjs", 'export default "shared";');
    await write("tools/data.json", '"data"');
    for (const folder of ["tools/native", "tools/bundled"]) {
      await write(`${folder}.json`, '"sibling"');
      await write(`${folder}/index.json`, '"index"');
    }
    await write(
      "package.json",
      '{"type":"module","imports":{"#later":"./later/mapped.mjs"}}',
    );
    const link = path.join(root, "tools/linked");
    const linkShared = () =>
      fs.symlink(path.join(root, "shared"), link, "junction");
    await linkShared();
    await write(
      "vite.config.mjs",
      `import settings from 'settings';
import linked from './tools/linked/copy.mjs';
import bundled from './tools/bundled/';
const data = './tools/data', native = './tools/native/', missing = './tools/missing.mjs';
const copy = [settings, linked, bundled, require(data), require(native)];
try { copy.push((await import(missing)).default); } catch {}
try { copy.push((await import('#later')).default); } catch {}
export default { define: { __COPY__: JSON.stringify(copy.join()) } };`,
    );

    const { metadataInputs } = (await fixture.compile()).compiled;
    // The core asks for a new bundle when one of its metadata inputs changes.
    for (const file of [
      "later/settings.ts",
      "tools/data.js",
      "tools/missing.mjs",
      "tools/native/index.js",
      "tools/bundled/index.ts",
      "later/mapped.mjs",
    ]) {
      assert.equal(metadataInputs[file], null, file);
      await write(file, "export default 'new';");
      await assert.rejects(
        fixture.compile(),
        { code: "fresh-worker-required" },
        file,
      );
      await fs.rm(path.join(root, file));
      await fixture.compile();
    }
    // A path with a last slash selects no file beside the folder.
    await write("tools/native.js", "");
    await write("tools/bundled.ts", "");
    await fixture.compile();
    assert.equal(
      metadataInputs["tools/linked/copy.mjs"],
      metadataInputs["shared/copy.mjs"],
    );
    await fs.unlink(link);
    await write("tools/linked/copy.mjs", 'export default "shared";');
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fs.rm(link, { recursive: true });
    await linkShared();
    await fixture.compile();
    await fixture.sidecar.call("shutdown");
  },
);

testViteVersions(
  "a file that replaces a folder in an extends lookup of a config import replaces the setup",
  async (context, vite) => {
    const fixture = await reviewFixture(context, "head", vite);
    const { root, write } = fixture;
    const settings = (file: string) =>
      JSON.stringify({ compilerOptions: { paths: { settings: [file] } } });
    await write("src/review.mockup.ts", reviewPage("__COPY__"));
    await write("before.ts", 'export default "before";');
    await write("after.ts", 'export default "after";');
    await write("tsconfig.json", '{"extends":"./base"}');
    // Vite fails on a folder in this place, so its own files use other settings.
    await write("src/tsconfig.json", "{}");
    await write("base.json", settings("./before.ts"));
    await write("base/other.txt", "");
    await write(
      "vite.config.mjs",
      "import copy from 'settings'; export default { define: { __COPY__: JSON.stringify(copy) } };",
    );
    const body = async () =>
      JSON.stringify(await fixture.render(await fixture.compile()));

    const { metadataInputs } = (await fixture.compile()).compiled;
    assert.equal(metadataInputs["base"], null);
    assert.match(await body(), /<body>before<\/body>/);
    // A new file in the folder decides nothing, so the worker keeps the setup.
    await write("base/later.txt", "");
    assert.match(await body(), /<body>before<\/body>/);

    await fs.rm(path.join(root, "base"), { recursive: true });
    await write("base", settings("./after.ts"));
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
    assert.match(await body(), /<body>after<\/body>/);
    await fixture.sidecar.call("shutdown");
  },
);

test("Vite rejects a file that takes over an import between two config loads", async (context) => {
  const fixture = await reviewFixture(context);
  const gate = await setupGate(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write("copy.js", 'export default "before";');
  await fixture.write(
    "vite.config.mjs",
    "import copy from './copy'; export default { define: { __COPY__: JSON.stringify(copy) } };",
  );
  await fixture.write(
    "mokly.vite.mjs",
    `import copy from './copy';
export default async ({ app }) => { ${gate.wait}; return { ...(await app()), base: '/' + copy }; };`,
  );
  fixture.params.viteInputs = { rebuildFiles: [], config: "mokly.vite.mjs" };

  await rejectSetupEdit(fixture, gate, "copy.ts", () =>
    fixture.write("copy.ts", 'export default "after";'),
  );
});

for (const name of ["./generated.mjs", "#generated"])
  test(`a file that a config creates between two imports of ${name} loads the setup again`, async (context) => {
    const fixture = await reviewFixture(context);
    await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
    await fixture.write(
      "package.json",
      '{"type":"module","imports":{"#generated":{"node":"./generated.mjs"}}}',
    );
    await fixture.write(
      "vite.config.mjs",
      `import { writeFileSync } from 'node:fs';
const name = '${name}';
const load = () => import(name).then((module) => module.default, () => 'missing');
const first = await load();
if (first === 'missing')
  writeFileSync(new URL('./generated.mjs', import.meta.url), 'export default 1');
export default { define: { __COPY__: JSON.stringify(first + '/' + (await load())) } };`,
    );
    await assert.rejects(fixture.compile(), { code: "fresh-worker-required" });
    await fixture.replaceWorker();
    const page = await fixture.render(await fixture.compile());
    assert.match(JSON.stringify(page), /<body>1\/1<\/body>/);
    await fixture.sidecar.call("shutdown");
  });

for (const [name, file, text] of [
  ["manifest", "tools/package.json", '{"type":"commonjs"}'],
  ["file in the place of a folder", "tools/data.js", ""],
] as const) {
  test(`a new ${name} beside a native config helper rejects the setup`, async (context) => {
    const fixture = await reviewFixture(context);
    const gate = await setupGate(context);
    await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
    await fixture.write("tools/copy.js", "export default 1;");
    await fixture.write("tools/data.json", "2");
    const folder = path.join(fixture.root, "tools/data.js");
    await fs.mkdir(folder);
    await fixture.write(
      "vite.config.mjs",
      `const file = './tools/copy.js', data = './tools/data';
const copy = (await import(file)).default + require(data);
${gate.wait};
export default { css: { postcss: {} }, define: { __COPY__: copy } };`,
    );
    await rejectSetupEdit(fixture, gate, file, async () => {
      if (path.join(fixture.root, file) === folder) await fs.rmdir(folder);
      await fixture.write(file, text);
    });
  });
}

test("a Serve edit replaces the setup when a lookup selects another file with equal bytes", async (context) => {
  const fixture = await reviewFixture(context);
  const { root, write } = fixture;
  const serveEdit = () =>
    fixture.sidecar.call<BundleResult>("bundle", {
      ...fixture.params,
      capture: "serveEdit",
    });
  const helper =
    "export default import.meta.url.split('/').slice(-2, -1).join();";
  await write("src/review.mockup.ts", reviewPage("__COPY__"));
  await write("one/copy.mjs", helper);
  await write("two/copy.mjs", helper);
  await write("tools/data/index.json", '"index"');
  await fs.mkdir(path.join(root, "tools/data.js"));
  const link = path.join(root, "tools/linked");
  const target = (folder: string) =>
    fs.symlink(path.join(root, folder), link, "junction");
  await target("one");
  await write(
    "vite.config.mjs",
    `import copy from './tools/linked/copy.mjs';
const data = './tools/data';
export default { css: { postcss: {} }, define: { __COPY__: JSON.stringify(copy + require(data)) } };`,
  );
  const first = await serveEdit();
  assert.equal((await serveEdit()).generation, first.generation);

  await fs.unlink(link);
  await target("two");
  await assert.rejects(serveEdit(), { code: "fresh-worker-required" });
  await fs.unlink(link);
  await target("one");
  assert.equal((await serveEdit()).generation, first.generation);

  await fs.rmdir(path.join(root, "tools/data.js"));
  await write("tools/data.js", "");
  await assert.rejects(serveEdit(), { code: "fresh-worker-required" });
  await fixture.sidecar.call("shutdown");
});

test("Mokly reports a config import whose TypeScript settings it cannot read", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write(
    "tools/tsconfig.json",
    '{"extends":5,"compilerOptions":{"paths":{"settings":["./settings.ts"]}}}',
  );
  await fixture.write("tools/settings.ts", 'export default "settings";');
  await fixture.write(
    "tools/mokly.vite.mjs",
    `import copy from 'settings';
export default async ({ app }) => ({ ...(await app()), define: { __COPY__: JSON.stringify(copy) } });`,
  );
  fixture.params.viteInputs = {
    rebuildFiles: [],
    config: "tools/mokly.vite.mjs",
  };
  await fixture.compile();
  assert.equal(
    fixture.sidecar.diagnostics.filter((line) =>
      line.includes('for the import of "settings"'),
    ).length,
    1,
  );
  await fixture.sidecar.call("shutdown");
});
