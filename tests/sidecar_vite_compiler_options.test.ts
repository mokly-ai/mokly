import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import { entry, pkg } from "./fixtures/vite_workspace.js";
import {
  built,
  folders,
  layoutWorker,
} from "./fixtures/vite_workspace_layout.js";

const layout = `${pkg}/layout.json`;
const options = (define: boolean, extra: object = {}) =>
  JSON.stringify({
    compilerOptions: { useDefineForClassFields: define, ...extra },
  });

/** A package whose `tsconfig.json` extends `layout.json`, and an edit of that file. */
async function optionsWorker(
  context: TestContext,
  text: string,
  files: Record<string, string> = {},
) {
  const fixture = await layoutWorker(context, "head", "./layout.json", {
    [layout]: text,
    ...files,
  });
  const file = path.join(fixture.head, layout);
  return {
    ...fixture,
    file,
    edit: (next: string | undefined) =>
      next === undefined ? fs.rm(file) : fs.writeFile(file, next),
  };
}

for (const [name, before, after] of [
  ["changes an option", options(true), options(false)],
  ["adds an option", folders("other"), options(true)],
  ["removes the file of an option", options(true), undefined],
  ["breaks the file", options(true), "{"],
  [
    "extends another file",
    options(true),
    '{"extends":"./next.json","compilerOptions":{"useDefineForClassFields":true}}',
  ],
] as const)
  test(`an edit of an extended configuration that ${name} needs a fresh Vite worker`, async (context) => {
    const { bundle, edit, worker } = await optionsWorker(context, before);
    await bundle();
    await edit(after);
    await assert.rejects(bundle(), { code: "fresh-worker-required" });
    await worker.sidecar.call("shutdown");
  });

for (const [name, before, after] of [
  ["changes only its bytes", options(true), ` ${options(true)}\n// note`],
  [
    "changes only its output folder",
    options(true, { outDir: "./one" }),
    options(true, { outDir: "./two" }),
  ],
  [
    "changes only the order of its options",
    options(true, { strict: true }),
    '{"compilerOptions":{"strict":true,"useDefineForClassFields":true}}',
  ],
  ["removes a file without options", folders("other"), undefined],
] as const)
  test(`an edit of an extended configuration that ${name} keeps the Vite worker`, async (context) => {
    const { bundle, edit, worker } = await optionsWorker(context, before);
    await bundle();
    await edit(after);
    await bundle();
    await worker.sidecar.call("shutdown");
  });

test("a link that moves to an equal configuration in another folder needs a fresh Vite worker", async (context) => {
  const { bundle, head, worker } = await layoutWorker(
    context,
    "head",
    "./config/tsconfig.json",
    Object.fromEntries(
      ["one", "two"].flatMap((folder) => [
        [`shared/${folder}/tsconfig.json`, '{"extends":"./base.json"}'],
        [`shared/${folder}/base.json`, options(folder === "one")],
      ]),
    ),
    { [`${pkg}/config`]: "shared/one" },
  );
  await bundle();
  const config = path.join(head, pkg, "config");
  await fs.unlink(config);
  await fs.symlink(path.join(head, "shared/two"), config, "junction");
  await assert.rejects(bundle(), { code: "fresh-worker-required" });
  await worker.sidecar.call("shutdown");
});

test("a request that does not use the package sees the edit of its options", async (context) => {
  const other = "src/other.mockup.ts";
  const { bundle, edit, worker } = await optionsWorker(context, options(true), {
    [other]: "export const value = 0;",
  });
  await bundle();
  await bundle(other);
  await edit(options(false));
  await assert.rejects(bundle(other), { code: "fresh-worker-required" });
  await worker.sidecar.call("shutdown");
});

/** A setup whose plugin changes the option each time that Vite compiles the package. */
const writer = {
  "vite.config.mjs": `import fs from "node:fs";
    const layout = new URL(${JSON.stringify(`./${layout}`)}, import.meta.url);
    let define = true;
    export default { plugins: [{ name: "writer", transform(_code, id) {
      if (!id.includes("/value.")) return;
      define = !define;
      fs.writeFileSync(layout,
        JSON.stringify({ compilerOptions: { useDefineForClassFields: define } }));
    } }] };`,
};

test("a plugin that writes an option in each transform keeps the Vite worker", async (context) => {
  const { bundle, file, head, worker } = await optionsWorker(
    context,
    options(true),
    writer,
  );
  await bundle();
  assert.equal(await fs.readFile(file, "utf8"), options(false));
  await fs.writeFile(
    path.join(head, built),
    "export const value = 'edited build';",
  );
  await bundle();
  assert.equal(await fs.readFile(file, "utf8"), options(true));
  await bundle();
  await worker.sidecar.call("shutdown");
});

for (const expected of [false, true])
  test(`an ${expected ? "expected" : "unexpected"} option write during a request ${expected ? "keeps the Vite worker" : "needs a fresh Vite worker"}`, async (context) => {
    const { bundle, worker } = await optionsWorker(
      context,
      options(true),
      writer,
    );
    const writes = { files: expected ? [layout] : [] };
    const { compiled } = await bundle(entry, writes);
    assert.deepEqual(compiled.vite?.changedLayouts, {
      [layout]: createHash("sha256").update(options(false)).digest("hex"),
    });
    if (expected) await bundle(entry, writes);
    else
      await assert.rejects(bundle(entry, writes), {
        code: "fresh-worker-required",
      });
    await worker.sidecar.call("shutdown");
  });

test("a Vite worker takes only the option state that a repeated write left", async (context) => {
  const { bundle, edit, worker } = await optionsWorker(context, options(true));
  const states = {
    [layout]: createHash("sha256").update(options(false)).digest("hex"),
  };
  await bundle();
  await edit(options(false));
  await bundle(entry, { files: [layout], states });
  await edit(options(true));
  await assert.rejects(bundle(entry, { files: [layout], states }), {
    code: "fresh-worker-required",
  });
  await worker.sidecar.call("shutdown");
});
