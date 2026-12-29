import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { WrittenInput } from "../packages/mokly/src/generated/sidecar/WrittenInput.js";

import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/** The state of a file as the core sees it, or `null` for no file. */
async function state(file: string): Promise<string | null> {
  const stat = await fs.stat(file, { bigint: true }).catch(() => undefined);
  return stat ? `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}` : null;
}

const child = `const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  execFileSync(process.execPath, ["-e",
    "require('node:fs').writeFileSync(process.argv[1], 'new')", fileURLToPath(a)]);`;
const read = `fs.readFileSync(a, "utf8");`;

test("Each load of main names the files that it changed as it left them", async (context) => {
  const root = await consumer(context, { ".storybook/main.mjs": "" });
  const data = (name: string) => path.join(root, "data", name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const left = async (
    name: string,
    text: string | null,
    read: boolean,
  ): Promise<WrittenInput> => ({
    path: `data/${name}`,
    read: read ? [digest("old")] : [],
    digest: text === null ? null : digest(text),
    state: await state(data(name)),
  });
  const cases: ReadonlyArray<
    [main: string, a?: [text: string | null, read: boolean]]
  > = [
    [read],
    [`${read} fs.writeFileSync(a, "new");`, ["new", true]],
    [`${read} fs.writeFileSync(a, "old");`, ["old", true]],
    [`fs.writeFileSync(a, "new"); ${read}`, ["new", false]],
    [`fs.writeFileSync(a, "new");`, ["new", false]],
    [`${read} await fs.promises.writeFile(a, "new");`, ["new", true]],
    [
      `${read} await new Promise((done) => fs.writeFile(a, "new", done));`,
      ["new", true],
    ],
    [
      `${read} await new Promise((done) => fs.createWriteStream(a).end("new", done));`,
      ["new", true],
    ],
    [`${read} ${child}`, ["new", true]],
    [`${read} fs.rmSync(a);`, [null, true]],
    [
      `${read} fs.rmSync(new URL(".", a), { recursive: true }); fs.mkdirSync(new URL(".", a));
      fs.writeFileSync(a, "old");`,
      ["old", true],
    ],
    [
      `${read} fs.writeFileSync(a, "new"); throw new Error("x");`,
      ["new", true],
    ],
    [`${read} fs.writeFileSync(a, "new"); process.exit(1);`, ["new", true]],
  ];
  for (const [change, expected] of cases) {
    await fs.mkdir(data(""), { recursive: true });
    await fs.writeFile(data("a.txt"), "old");
    await fs.writeFile(
      path.join(root, ".storybook/main.mjs"),
      `import fs from "node:fs";
      const a = new URL("../data/a.txt", import.meta.url);
      ${change}
      export default { stories: ["../specs"] };`,
    );
    sidecar.mainWrites.length = 0;
    await sidecar.call("readStorybook", {
      sourceRoot: root,
      configurationDirectory: ".",
      folder: ".storybook",
      repositoryRoots: [],
      moduleResolution: bundleParams().moduleResolution,
      optional: true,
    });
    const [writes, ...others] = sidecar.mainWrites;
    assert.deepEqual(others, [], change);
    if (!expected) {
      assert.equal(writes, undefined, change);
      continue;
    }
    assert.ok(writes, change);
    assert.equal(writes.sourceRoot, root);
    assert.ok(writes.inputs.includes(".storybook/main.mjs"), change);
    assert.deepEqual(
      writes.written,
      [await left("a.txt", ...expected)],
      change,
    );
  }
  await sidecar.call("shutdown");
});

test("A change after the last write of a main load keeps the state of that write", async (context) => {
  const root = await consumer(context, {
    "data/a.txt": "old",
    ".storybook/main.mjs": `import fs from "node:fs";
      const at = (name) => new URL("../data/" + name, import.meta.url);
      fs.readFileSync(at("a.txt"));
      fs.writeFileSync(at("a.txt"), "new");
      fs.writeFileSync(at("written"), "");
      while (!fs.existsSync(at("changed")))
        await new Promise((resolve) => setTimeout(resolve, 10));
      export default { stories: ["../specs"] };`,
  });
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const reply = sidecar.call("readStorybook", {
    sourceRoot: root,
    configurationDirectory: ".",
    folder: ".storybook",
    repositoryRoots: [],
    moduleResolution: bundleParams().moduleResolution,
    optional: true,
  });
  while (!(await fs.readdir(path.join(root, "data"))).includes("written"))
    await new Promise((resolve) => setTimeout(resolve, 10));
  const written = await state(path.join(root, "data/a.txt"));
  await fs.writeFile(path.join(root, "data/a.txt"), "a person");
  await fs.writeFile(path.join(root, "data/changed"), "");
  await reply;
  const input = sidecar.mainWrites[0]?.written.find(
    ({ path }) => path === "data/a.txt",
  );
  assert.equal(input?.state, written);
  assert.notEqual(input?.state, await state(path.join(root, "data/a.txt")));
  await sidecar.call("shutdown");
});
