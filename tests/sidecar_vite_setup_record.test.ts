import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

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

test("a config can create a missing file and import it again", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write(
    "vite.config.mjs",
    `import { writeFileSync } from 'node:fs';
const file = './generated.mjs';
const load = async () => (await import(file)).default;
const copy = await load().catch(() => {
  writeFileSync(new URL(file, import.meta.url), 'export default "generated"');
  return load();
});
export default { define: { __COPY__: JSON.stringify(copy) } };`,
  );
  const page = await fixture.render(await fixture.compile());
  assert.match(JSON.stringify(page), /<body>generated<\/body>/);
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
