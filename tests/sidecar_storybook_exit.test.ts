import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import type { TestContext } from "node:test";

import type { ReadStorybookReply } from "../packages/mokly/src/generated/sidecar/ReadStorybookReply.js";

import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

const digest = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/** Give the data files, by name, that each read of a `main` reports as inputs. */
async function reader(context: TestContext, files: Record<string, string>) {
  const root = await consumer(context, { ".storybook/main.mjs": "", ...files });
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  return {
    root,
    close: () => sidecar.call("shutdown"),
    dataInputs: (main: string, optional = true) =>
      dataInputs(sidecar, root, main, optional),
  };
}

async function dataInputs(
  sidecar: ReturnType<typeof startSidecar>,
  root: string,
  main: string,
  optional: boolean,
) {
  await fs.writeFile(
    path.join(root, ".storybook/main.mjs"),
    `import fs from "node:fs";
    const data = (name) => new URL("../data/" + name, import.meta.url);
    ${main}
    export default { stories: ["../specs"] };`,
  );
  const reply = await sidecar.call<ReadStorybookReply>("readStorybook", {
    sourceRoot: root,
    configurationDirectory: ".",
    folder: ".storybook",
    repositoryRoots: [],
    moduleResolution: bundleParams().moduleResolution,
    optional,
  });
  const failed = "mainError" in reply;
  assert.equal(failed, !optional, main);
  if (failed) assert.match(reply.mainError, /main\.mjs: Storybook 10\./);
  else assert.deepEqual(reply.entries, [], main);
  const { inputs } = failed ? reply.reads : reply;
  assert.ok(inputs.some(({ path }) => path === ".storybook/main.mjs"));
  return Object.fromEntries(
    inputs
      .filter((input) => input.path.startsWith("data/"))
      .map((input) => [input.path, input.digest]),
  );
}

test("A main file that ends its worker keeps each file that it read before", async (context) => {
  const files = Object.fromEntries(
    Array.from({ length: 5_000 }, (_, index) => [
      `data/many/${index}.txt`,
      `value ${index}`,
    ]),
  );
  const { dataInputs, close } = await reader(context, {
    "data/one.txt": "one",
    "data/two.txt": "two",
    ...files,
  });
  const read = `fs.readFileSync(data("one.txt")); await fs.promises.readFile(data("two.txt"));`;
  const never = "await new Promise((resolve) => setTimeout(resolve, 60_000));";
  for (const main of [
    `${read} process.exit(1);`,
    `${read} process.exit(0);`,
    `${read} setTimeout(() => { throw new Error("late"); }, 0); ${never}`,
    `${read} Promise.reject(new Error("late")); ${never}`,
  ])
    for (const optional of [true, false])
      assert.deepEqual(
        await dataInputs(main, optional),
        { "data/one.txt": digest("one"), "data/two.txt": digest("two") },
        main,
      );
  const many = await dataInputs(
    `for (let index = 0; index < 5_000; index++)
      fs.readFileSync(data("many/" + index + ".txt"));
    process.exit(1);`,
  );
  assert.deepEqual(
    many,
    Object.fromEntries(
      Object.entries(files).map(([file, text]) => [file, digest(text)]),
    ),
  );
  await close();
});

test("A main file that ends its worker gives no file that it changed itself", async (context) => {
  const { root, dataInputs, close } = await reader(context, {
    "data/kept.txt": "kept",
  });
  await fs.symlink(
    path.join(root, "data"),
    path.join(root, "linked"),
    "junction",
  );
  for (const change of [
    `fs.writeFileSync(data("a.txt"), "new");`,
    `fs.appendFileSync(data("a.txt"), "new");`,
    `await fs.promises.writeFile(data("a.txt"), "new");`,
    `await new Promise((done) => fs.writeFile(data("a.txt"), "new", done));`,
    `fs.closeSync(fs.openSync(data("a.txt"), "w"));`,
    `await (await fs.promises.open(data("a.txt"), "r+")).close();`,
    `await new Promise((done) => fs.createWriteStream(data("a.txt")).end("new", done));`,
    `fs.copyFileSync(data("kept.txt"), data("a.txt"));`,
    `fs.renameSync(data("b.txt"), data("a.txt"));`,
    `fs.rmSync(data("a.txt"));`,
    `await fs.promises.unlink(data("a.txt"));`,
    `fs.writeFileSync(new URL("../linked/a.txt", import.meta.url), "new");`,
    `void fs.promises.open(data("a.txt"), "w");`,
    `fs.symlinkSync("..", data("up"), "dir"); fs.writeFileSync(data("up/data/a.txt"), "new"); fs.rmSync(data("up"));`,
  ]) {
    await fs.rm(path.join(root, "data/a.txt"), { force: true });
    await fs.writeFile(path.join(root, "data/a.txt"), "a");
    await fs.writeFile(path.join(root, "data/b.txt"), "b");
    assert.deepEqual(
      await dataInputs(
        `fs.readFileSync(data("kept.txt")); fs.readFileSync(data("a.txt"));
        ${change} process.exit(1);`,
      ),
      { "data/kept.txt": digest("kept") },
      change,
    );
  }
  const helper = `const { execFileSync, spawn } = await import("node:child_process");
    const { Worker } = await import("node:worker_threads");
    const { once } = await import("node:events");
    const { fileURLToPath } = await import("node:url");
    const script = "require('node:fs').writeFileSync(" + JSON.stringify(fileURLToPath(data("a.txt"))) + ", 'a')";
    fs.readFileSync(data("kept.txt")); fs.readFileSync(data("a.txt"));`;
  const kept = { "data/kept.txt": digest("kept") };
  for (const [change, expected] of [
    ['execFileSync(process.execPath, ["-e", script]);', kept],
    ['await once(spawn(process.execPath, ["-e", script]), "exit");', kept],
    ['await once(new Worker(script, { eval: true }), "exit");', kept],
    ['spawn(process.execPath, ["-e", "setTimeout(() => {}, 1_000)"]);', {}],
    [
      'await once(spawn("mokly-no-such-command").on("error", () => {}), "close");',
      { "data/a.txt": digest("a"), ...kept },
    ],
  ] as const)
    assert.deepEqual(
      await dataInputs(`${helper} ${change} process.exit(1);`),
      expected,
      change,
    );
  await close();
});
