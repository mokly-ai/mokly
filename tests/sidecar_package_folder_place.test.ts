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
    const { text, metadataInputs } =
      await fixture.transform("src/near/page.css");
    assert.match(text, /color: teal/u);
    assert.equal(metadataInputs[`src/${near}/skin.css`], null);
    await fixture.sidecar.call("shutdown");
  },
);
