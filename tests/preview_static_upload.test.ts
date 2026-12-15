import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test, { type TestContext } from "node:test";

import { repositoryRoot } from "./helpers/fixture.js";

const SCRIPT = path.join(repositoryRoot, "scripts/preview/static-upload.mjs");
/** The files of a static upload, Pages metadata included. */
const STATIC_FILES = {
  _headers: "/*\n  X-Content-Type-Options: nosniff\n",
  _redirects: "/old /new 301\n",
  "index.html": "<p>site</p>",
  // Only the top-level entry is a Pages Function.
  "assets/_worker.js": "static script",
};
const warning = (entry: string) =>
  `::warning title=Server code removed::Pages runs ${entry} as server code, so the preview deploy removed it and publishes the static files only.\n`;

/** Write the files into a new upload folder that the test removes. */
async function upload(t: TestContext, files: Record<string, string>) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "mokly-upload-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const directory = path.join(root, "upload");
  for (const [name, text] of Object.entries(files)) {
    await fs.mkdir(path.dirname(path.join(directory, name)), {
      recursive: true,
    });
    await fs.writeFile(path.join(directory, name), text);
  }
  return { root, directory };
}

/** Run the script as the deploy jobs run it. */
function prepare(directory: string) {
  const result = spawnSync(process.execPath, [SCRIPT, directory], {
    encoding: "utf8",
  });
  assert.ifError(result.error);
  return result;
}

/** Each file under the folder, with its text. */
async function contents(directory: string) {
  const files: Record<string, string> = {};
  for (const entry of await fs.readdir(directory, {
    recursive: true,
    withFileTypes: true,
  }))
    if (entry.isFile()) {
      const file = path.join(entry.parentPath, entry.name);
      files[path.relative(directory, file)] = await fs.readFile(file, "utf8");
    }
  return files;
}

test("a _worker.js file and its routes go, and every static file stays", async (t) => {
  const { directory } = await upload(t, {
    ...STATIC_FILES,
    "_worker.js": "export default { fetch() {} };",
    "_routes.json": '{"version":1,"include":["/*"],"exclude":[]}',
  });
  const result = prepare(directory);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(
    result.stdout,
    warning(path.join(directory, "_worker.js")) +
      warning(path.join(directory, "_routes.json")),
  );
  assert.deepEqual(await contents(directory), STATIC_FILES);
});

test("a _worker.js folder goes as a whole", async (t) => {
  const { directory } = await upload(t, {
    ...STATIC_FILES,
    "_worker.js/index.js": "export default { fetch() {} };",
    "_worker.js/chunks/route.js": "export const route = 1;",
  });
  const result = prepare(directory);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, warning(path.join(directory, "_worker.js")));
  assert.deepEqual(await contents(directory), STATIC_FILES);
});

test("a _worker.js link goes, and its target stays", async (t) => {
  const { root, directory } = await upload(t, STATIC_FILES);
  const target = path.join(root, "worker.js");
  await fs.writeFile(target, "export default {};");
  await fs.symlink(target, path.join(directory, "_worker.js"));
  const result = prepare(directory);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, warning(path.join(directory, "_worker.js")));
  assert.deepEqual(await contents(directory), STATIC_FILES);
  assert.equal(await fs.readFile(target, "utf8"), "export default {};");
});

test("a static upload stays as it is, with no warning", async (t) => {
  const { directory } = await upload(t, STATIC_FILES);
  const result = prepare(directory);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.deepEqual(await contents(directory), STATIC_FILES);
});
