import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { WrittenFile } from "../packages/mokly/src/generated/sidecar/WrittenFile.js";

import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/** The state of a file as the core sees it, or `null` for no file. */
async function state(file: string): Promise<string | null> {
  const opened = await fs.open(file).catch(() => undefined);
  if (!opened) return null;
  // On Windows, the state of a path can name another volume than that of an open file.
  const stat = await opened.stat({ bigint: true });
  await opened.close();
  return `${stat.dev}:${stat.ino}:${stat.size}:${stat.mtimeNs}`;
}

const child = `const { execFileSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  execFileSync(process.execPath, ["-e",
    "require('node:fs').writeFileSync(process.argv[1], 'new')", fileURLToPath(a)]);`;
const read = `fs.readFileSync(a, "utf8");`;

const params = (sourceRoot: string) => ({
  sourceRoot,
  configurationDirectory: ".",
  folder: ".storybook",
  repositoryRoots: [],
  moduleResolution: bundleParams().moduleResolution,
  optional: true,
});

test("Each load of main names its inputs and the files that it changed", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "" }),
  );
  const data = path.join(root, "data/a.txt");
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const cases: ReadonlyArray<
    [main: string, read: boolean, left?: string | null]
  > = [
    [read, true],
    ["", false],
    [`${read} fs.writeFileSync(a, "new");`, true, "new"],
    [`${read} fs.writeFileSync(a, "old");`, true, "old"],
    [`fs.writeFileSync(a, "new"); ${read}`, false, "new"],
    [`fs.writeFileSync(a, "new");`, false, "new"],
    [`${read} await fs.promises.writeFile(a, "new");`, true, "new"],
    [
      `${read} await new Promise((done) => fs.writeFile(a, "new", done));`,
      true,
      "new",
    ],
    [
      `${read} await new Promise((done) => fs.createWriteStream(a).end("new", done));`,
      true,
      "new",
    ],
    [`${read} ${child}`, true, "new"],
    [`${read} fs.rmSync(a);`, true, null],
    [
      `${read} fs.rmSync(new URL(".", a), { recursive: true }); fs.mkdirSync(new URL(".", a));
      fs.writeFileSync(a, "old");`,
      true,
      "old",
    ],
    [`${read} fs.writeFileSync(a, "new"); throw new Error("x");`, true, "new"],
    [`${read} fs.writeFileSync(a, "new"); process.exit(1);`, true, "new"],
  ];
  for (const [change, read, left] of cases) {
    await fs.mkdir(path.dirname(data), { recursive: true });
    await fs.writeFile(data, "old");
    await fs.writeFile(
      path.join(root, ".storybook/main.mjs"),
      `import fs from "node:fs";
      const a = new URL("../data/a.txt", import.meta.url);
      ${change}
      export default { stories: ["../specs"] };`,
    );
    sidecar.mainLoads.length = 0;
    await sidecar.call("readStorybook", params(root));
    const [load, ...others] = sidecar.mainLoads;
    assert.deepEqual(others, [], change);
    assert.ok(load, change);
    assert.equal(load.sourceRoot, root);
    assert.equal(load.inputs[".storybook/main.mjs"]?.length, 1, change);
    assert.deepEqual(
      load.inputs["data/a.txt"] ?? [],
      read ? [digest("old")] : [],
      change,
    );
    const written: WrittenFile[] =
      left === undefined
        ? []
        : [
            {
              path: "data/a.txt",
              digest: left === null ? null : digest(left),
              state: await state(data),
            },
          ];
    assert.deepEqual(load.written, written, change);
  }
  await sidecar.call("shutdown");
});

test("A change after the last write of a main load keeps the state of that write", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "" }),
  );
  const data = (name: string) => path.join(root, "data", name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const readData = `fs.readFileSync(at("a.txt"));`;
  for (const change of [
    `${readData} fs.writeFileSync(at("a.txt"), "new");`,
    `${readData} fs.cpSync(at("../other/"), at("./"), { recursive: true });`,
    `fs.cpSync(at("../other/"), at("./"), { recursive: true }); ${readData}`,
    `${readData} fs.rmSync(at("./"), { recursive: true }); fs.renameSync(at("../other"), at("../data"));`,
    `${readData} fs.mkdirSync(at("z/")); fs.writeFileSync(at("../other/z"), "");
      try { fs.cpSync(at("../other/"), at("./"), { recursive: true }); } catch {}`,
  ]) {
    await fs.rm(data("."), { recursive: true, force: true });
    await fs.mkdir(path.join(root, "other"), { recursive: true });
    await fs.writeFile(path.join(root, "other/a.txt"), "new");
    await fs.mkdir(data("."));
    await fs.writeFile(data("a.txt"), "old");
    await fs.writeFile(
      path.join(root, ".storybook/main.mjs"),
      `import fs from "node:fs";
      const at = (name) => new URL("../data/" + name, import.meta.url);
      ${change}
      fs.writeFileSync(at("written"), "");
      while (!fs.existsSync(at("changed")))
        await new Promise((resolve) => setTimeout(resolve, 10));
      export default { stories: ["../specs"] };`,
    );
    sidecar.mainLoads.length = 0;
    const reply = sidecar.call("readStorybook", params(root));
    while (!(await state(data("written"))))
      await new Promise((resolve) => setTimeout(resolve, 10));
    const written = await state(data("a.txt"));
    await fs.writeFile(data("a.txt"), "a person");
    await fs.writeFile(data("changed"), "");
    await reply;
    const file = sidecar.mainLoads[0]?.written.find(
      ({ path }) => path === "data/a.txt",
    );
    assert.deepEqual(
      file,
      { path: "data/a.txt", digest: null, state: written },
      change,
    );
  }
  await sidecar.call("shutdown");
});
