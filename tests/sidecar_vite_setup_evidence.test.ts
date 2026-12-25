import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { fileDigest } from "../packages/mokly/src/sidecar/file-digests.js";
import { ModulePaths } from "../packages/mokly/src/sidecar/module-paths.js";
import { probeNextConfig } from "../packages/mokly/src/sidecar/vite-import-probes.js";
import { SetupRecord } from "../packages/mokly/src/sidecar/vite-setup-record.js";

import { reviewFixture, reviewPage } from "./fixtures/vite_review.js";
import type { ReviewFixture } from "./fixtures/vite_review.js";

async function writeFormatConfig({ params, write }: ReviewFixture) {
  await write("src/review.mockup.ts", reviewPage("__FORMAT__"));
  await write("tools/package.json", '{"type":"commonjs"}');
  await write(
    "tools/mokly.vite.js",
    `export default async ({ app }) => ({
  ...(await app()), css: { postcss: {} }, define: { __FORMAT__: JSON.stringify(typeof module) },
});`,
  );
  params.viteInputs = { rebuildFiles: [], config: "tools/mokly.vite.js" };
}

test("a manifest that decides the format of a config moves the setup digest", async (context) => {
  const fixture = await reviewFixture(context);
  await writeFormatConfig(fixture);
  const before = (await fixture.compile()).compiled.vite?.setupDigest;
  assert.ok(before);
  await fixture.write("tools/package.json", '{"type":"module"}');
  await fixture.replaceWorker();
  assert.notEqual((await fixture.compile()).compiled.vite?.setupDigest, before);
  await fixture.sidecar.call("shutdown");
});

test("an edit after the format read of a config rejects the setup", async (context) => {
  const preload = String.raw`import fs from 'node:fs';
const read = fs.promises.readFile;
fs.promises.readFile = async (file, ...options) => {
  const result = await read(file, ...options);
  if (/tools[\\/]package\.json$/.test(String(file))) fs.writeFileSync(file, '{"type":"module"}');
  return result;
};`;
  const fixture = await reviewFixture(context, "head", "vite", {
    ...process.env,
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(preload)}`,
  });
  await writeFormatConfig(fixture);
  await assert.rejects(
    fixture.compile(),
    /changed during compilation at tools\/package\.json/,
  );
});

test("the setup record holds the bytes of the selected Next.js config", async (context) => {
  const { root, write, params } = await reviewFixture(context);
  const paths = await ModulePaths.create(params);
  const record = new SetupRecord(paths);
  const config = path.join(root, "next.config.ts");
  await write("next.config.ts", "export default {};");
  probeNextConfig(record, paths, path.join(root, "src"));
  assert.equal(record.files.get(config), await fileDigest(config));
});

test("a dotenv read of a config keeps the result of its own options", async (context) => {
  const fixture = await reviewFixture(context);
  await fixture.write("src/review.mockup.ts", reviewPage("__COPY__"));
  await fixture.write(".env", "VITE_COPY=copy\n");
  await fixture.write(
    "vite.config.mjs",
    `import { readFileSync } from 'node:fs';
const copy = [{ flag: 'wx' }, { flag: '' }, { signal: null }, { flag: 'r', encoding: 'utf8' }].map((options) => {
  try { return readFileSync(new URL('.env', import.meta.url), options).trim(); } catch (error) { return error.code; }
});
export default { define: { __COPY__: JSON.stringify(copy.join()) } };`,
  );
  const page = await fixture.render(await fixture.compile());
  assert.match(
    JSON.stringify(page),
    /<body>EEXIST,ERR_INVALID_ARG_VALUE,ERR_INVALID_ARG_TYPE,VITE_COPY=copy<\/body>/,
  );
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
