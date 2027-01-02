import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";

import { testViteVersions } from "./fixtures/vite/support.js";
import { lookupFixture } from "./fixtures/vite_lookups.js";
import { reviewPage } from "./fixtures/vite_review.js";
import {
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { startSidecar } from "./helpers/sidecar.js";

const near = "near/node_modules/shared";
const far = "node_modules/shared";
const imports = 'import "shared/part"; import "shared/dir";';

/**
 * The nearer copy passes `part`, because a folder has the place of its file. In the farther
 * copy, a folder has the place of the better file `dir.js`.
 */
async function install(root: string) {
  for (const copy of [near, far])
    await write(path.join(root, copy, "package.json"), '{"name":"shared"}');
  for (const file of ["part.js", "dir/index.js", "index.js"])
    await write(path.join(root, far, file), "module.exports = 1;");
  for (const folder of [`${near}/part.js`, `${far}/dir.js`])
    await fs.mkdir(path.join(root, folder), { recursive: true });
}

function assertPlaces({ compiled }: BundleResult, base = "") {
  const limited = [`${far}/dir.js`, `${near}/part.js`].map(
    (file) => base + file,
  );
  for (const file of limited)
    assert.ok(compiled.limitedPlaces?.includes(file), file);
  for (const file of compiled.limitedPlaces ?? [])
    assert.ok(limited.includes(file), file);
  const input = (file: string) => compiled.metadataInputs[base + file];
  assert.equal(input(`${near}/part.js`), null, "a folder in a passed copy");
  assert.equal(input(`${far}/dir.js`), null, "a folder in the supplying copy");
  // No file takes the place of a package, or of the folder that holds the file.
  for (const folder of [near, far, `${far}/dir`])
    assert.equal(input(folder), undefined, folder);
}

test("a bundle records a folder in place of a package file as an absent file", async (context) => {
  const root = await nativeRoot(context);
  await install(root);
  // Vite does not pass a copy that has no entry.
  await write(path.join(root, "near/entry.mjs"), `${imports} import "shared";`);
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const params = { ...nativeParams(root), entryFiles: ["near/entry.mjs"] };
  assertPlaces(await sidecar.call<BundleResult>("bundle", params));
  await sidecar.call("shutdown");
});

test("a bundle names the written place of a link that leads to a folder", async (context) => {
  const root = await nativeRoot(context);
  await install(root);
  await write(path.join(root, "near/entry.mjs"), 'import "shared/part";');
  await fs.rmdir(path.join(root, near, "part.js"));
  await fs.mkdir(path.join(root, near, "other"));
  await fs.symlink("other", path.join(root, near, "part.js"), "junction");
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const params = { ...nativeParams(root), entryFiles: ["near/entry.mjs"] };
  const { compiled } = await sidecar.call<BundleResult>("bundle", params);
  assert.deepEqual(compiled.limitedPlaces, [`${near}/part.js`]);
  assert.equal(compiled.metadataInputs[`${near}/part.js`], null);
  await sidecar.call("shutdown");
});

test("a bundle records where a folder can win over a package that is one file", async (context) => {
  const root = await nativeRoot(context);
  const entry = { ...nativeParams(root), entryFiles: ["a/b/c/entry.mjs"] };
  const files = {
    "a/b/c/entry.mjs": 'import "shared"; import "other"; import "shared/part";',
    "a/b/c/node_modules/shared/package.json": '{"main":"./gone.js"}',
    "a/b/node_modules/shared.js": "",
    // Nothing searches the folder beside the file or a copy above it.
    "a/b/node_modules/shared/package.json": "{}",
    "node_modules/shared/part.js": "",
    "node_modules/shared/package.json": "{}",
    "a/b/c/node_modules/other/package.json": "{}",
    "a/node_modules/other/index.js": "",
    "a/node_modules/other/package.json": "{}",
  };
  for (const [file, text] of Object.entries(files))
    await write(path.join(root, file), text);
  await fs.mkdir(path.join(root, "a/b/c/node_modules/shared/index.js"));
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { compiled } = await sidecar.call<BundleResult>("bundle", entry);
  const passed = "a/b/c/node_modules/shared";
  const limited = compiled.limitedPlaces ?? [];
  for (const file of ["gone.js", "index.js", "index.ts", "gone.js/index.js"]) {
    assert.ok(limited.includes(`${passed}/${file}`), file);
    assert.equal(compiled.metadataInputs[`${passed}/${file}`], null, file);
  }
  for (const file of limited) assert.ok(file.startsWith(passed), file);
  const exact = "a/b/c/node_modules/other/index.js";
  assert.equal(compiled.metadataInputs[exact], null, "a package with a folder");
  await sidecar.call("shutdown");
});

testViteVersions(
  "a Vite request records a folder in place of a package file as an absent file",
  async (context, vite) => {
    const fixture = await lookupFixture(context, vite);
    await install(path.join(fixture.root, "src"));
    await fixture.write("src/near/value.ts", imports);
    await fixture.write(
      "src/review.mockup.ts",
      reviewPage('"page"', 'import "./near/value";'),
    );
    assertPlaces(await fixture.compile(), "src/");
    await fixture.write(`src/${far}/skin.css`, ".skin { color: teal }");
    await fs.mkdir(path.join(fixture.root, `src/${near}/skin.css`));
    await fixture.write("src/near/page.css", '@import "shared/skin.css";');
    const { text, metadataInputs, limitedPlaces } =
      await fixture.transform("src/near/page.css");
    assert.match(text, /color: teal/u);
    assert.equal(metadataInputs[`src/${near}/skin.css`], null);
    assert.ok(limitedPlaces?.includes(`src/${near}/skin.css`));
    const nearer = "src/near/node_modules/one";
    await fixture.write("src/node_modules/one.css", ".one { color: teal }");
    await fixture.write(`${nearer}/package.json`, '{"style":"./a.css"}');
    await fixture.write("src/near/sheet.css", '@import "one";');
    const one = await fixture.transform("src/near/sheet.css");
    assert.match(one.text, /color: teal/u);
    assert.equal(one.metadataInputs[`${nearer}/a.css`], null);
    assert.ok(one.limitedPlaces?.includes(`${nearer}/a.css`));
    await fixture.sidecar.call("shutdown");
  },
);
