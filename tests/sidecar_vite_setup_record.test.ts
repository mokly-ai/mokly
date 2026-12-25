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
    const link = path.join(root, "tools/linked");
    const linkShared = () =>
      fs.symlink(path.join(root, "shared"), link, "junction");
    await linkShared();
    await write(
      "vite.config.mjs",
      `import settings from 'settings';
import linked from './tools/linked/copy.mjs';
const data = './tools/data', missing = './tools/missing.mjs';
const copy = [settings, linked, require(data)];
try { copy.push((await import(missing)).default); } catch {}
export default { define: { __COPY__: JSON.stringify(copy.join()) } };`,
    );

    const { metadataInputs } = (await fixture.compile()).compiled;
    // The core asks for a new bundle when one of its metadata inputs changes.
    for (const file of [
      "later/settings.ts",
      "tools/data.js",
      "tools/missing.mjs",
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

const importsAgain = (
  between: string,
) => `import { writeFileSync } from 'node:fs';
const file = './generated.mjs';
const load = () => import(file).then((module) => module.default, () => 'missing');
const first = await load();
if (first === 'missing') { ${between}; }
export default { define: { __COPY__: JSON.stringify(first + '/' + (await load())) } };`;

test("a file that a config creates between two imports loads the setup again", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write(
    "vite.config.mjs",
    importsAgain(
      "writeFileSync(new URL(file, import.meta.url), 'export default 1')",
    ),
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

test("a manifest that decides the format of a config moves the setup digest", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__FORMAT__"));
  await fixture.write("tools/package.json", '{"type":"commonjs"}');
  await fixture.write(
    "tools/mokly.vite.js",
    `export default async ({ app }) => ({
  ...(await app()), css: { postcss: {} }, define: { __FORMAT__: JSON.stringify(typeof module) },
});`,
  );
  fixture.params.viteInputs = {
    rebuildFiles: [],
    config: "tools/mokly.vite.js",
  };
  const before = (await fixture.compile()).compiled.vite?.setupDigest;
  assert.ok(before);
  await fixture.write("tools/package.json", '{"type":"module"}');
  await fixture.replaceWorker();
  assert.notEqual((await fixture.compile()).compiled.vite?.setupDigest, before);
  await fixture.sidecar.call("shutdown");
});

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
    '{"extends":"absent-base","compilerOptions":{"paths":{"settings":["./settings.ts"]}}}',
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

test("a dotenv read of a config keeps the result of its own flag", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write(".env", "VITE_COPY=copy\n");
  await fixture.write(
    "vite.config.mjs",
    `import { readFileSync } from 'node:fs';
let copy = 'read';
try { readFileSync(new URL('.env', import.meta.url), { flag: 'wx' }); } catch (error) { copy = error.code; }
export default { define: { __COPY__: JSON.stringify(copy) } };`,
  );
  const page = await fixture.render(await fixture.compile());
  assert.match(JSON.stringify(page), /<body>EEXIST<\/body>/);
  await fixture.sidecar.call("shutdown");
});

test("Mokly reports a dotenv file that Vite reads without a recorded read", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage('"entry"'));
  await fixture.write(".env", "VITE_COPY=recorded\n");
  await fixture.write("env/.env", "VITE_COPY=unseen\n");
  await fixture.write(
    "vite.config.mjs",
    `import path from 'node:path';
export default { plugins: [{ name: 'env', configResolved(config) {
  config.envDir = path.join(config.root, 'env');
} }] };`,
  );
  await fixture.compile();
  assert.deepEqual(
    fixture.sidecar.diagnostics.filter((line) => line.includes(".env")),
    [
      "Mokly did not see the read of env/.env by the Vite setup, so it can miss an edit of this file while the setup loads. Restart Mokly after such an edit.",
    ],
  );
  await fixture.sidecar.call("shutdown");
});
