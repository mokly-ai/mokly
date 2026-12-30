import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";
import { serialize } from "node:v8";
import { gzipSync } from "node:zlib";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import {
  installStateDigest,
  installStateFiles,
} from "../packages/mokly/src/sidecar/install-state-files.js";

import { viteFixture } from "./fixtures/vite/support.js";
import { startSidecar } from "./helpers/sidecar.js";

async function modules(context: TestContext) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-install-"));
  context.after(() => fs.rm(root, { recursive: true, force: true }));
  return path.join(root, "node_modules");
}

test("the state file of pnpm follows the virtual store of the project", async (context) => {
  const root = await modules(context);
  await fs.mkdir(root);
  const project = path.dirname(root);
  const extra = async (text: string) => {
    await fs.writeFile(path.join(root, ".modules.yaml"), text);
    return installStateFiles(root)
      .map(({ file }) => path.relative(project, file))
      .slice(5);
  };
  const lock = [path.join("store", "v", "lock.yaml")];
  assert.deepEqual(
    await extra('{\n  "virtualStoreDir": "../store/v",\n  "skipped": []\n}'),
    lock,
  );
  assert.deepEqual(
    await extra("skipped: []\nvirtualStoreDir: ../store/v\n"),
    lock,
  );
  assert.deepEqual(await extra("virtualStoreDir: '../store/v'\n"), lock);
  const absolute = JSON.stringify(path.join(project, "store", "v"));
  assert.deepEqual(await extra(`{\n"virtualStoreDir":${absolute}\n}`), lock);
  assert.deepEqual(await extra('{\n  "virtualStoreDir": ".pnpm"\n}'), []);
  assert.deepEqual(await extra("layoutVersion: 5\n"), []);
});

test("the digest of an installation does not depend on the folder of the checkout", async (context) => {
  const files = installStateFiles(await modules(context));
  const digest = (name: string, bytes: string | Buffer) => {
    const state = files.find(({ file }) => file.endsWith(name));
    assert.ok(state);
    return installStateDigest(state, Buffer.from(bytes));
  };
  const npm = (name: string, packages: object) =>
    digest(".package-lock.json", JSON.stringify({ name, packages }));
  assert.equal(npm("first", {}), npm("second", {}));
  assert.notEqual(npm("first", {}), npm("first", { inner: {} }));
  const berry = (builds: [string, string][], version = "1") =>
    digest(
      "install-state.gz",
      gzipSync(
        serialize({
          storedResolutions: new Map([["inner", version]]),
          storedBuildState: new Map(builds),
        }),
      ),
    );
  assert.notEqual(berry([], "1"), berry([], "2"));
  assert.equal(berry([["inner", "first"]]), berry([["inner", "second"]]));
  assert.notEqual(berry([["inner", "first"]]), berry([]));
  assert.notEqual(
    digest("install-state.gz", "one"),
    digest("install-state.gz", "two"),
  );
});

test("a Vite request reports a state file that a config writes, and a later one needs a fresh worker", async (context) => {
  const { root, params } = await viteFixture(context, "vite-floor");
  const lock = path.join(root, "node_modules/.package-lock.json");
  await fs.appendFile(
    path.join(root, "vite.config.ts"),
    `\nimport { writeFileSync } from "node:fs";
writeFileSync(${JSON.stringify(lock)}, '{"written":true}');`,
  );
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const { compiled } = await sidecar.call<BundleResult>("bundle", params);
  assert.equal(
    compiled.metadataInputs["node_modules/.package-lock.json"],
    null,
  );
  assert.deepEqual(
    sidecar.mainLoads.flatMap(({ written }) =>
      written.map((file) => file.path),
    ),
    ["node_modules/.package-lock.json"],
  );
  await assert.rejects(sidecar.call("bundle", params), {
    code: "fresh-worker-required",
  });
});
