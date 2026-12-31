import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { MainLoad } from "../packages/mokly/src/generated/sidecar/MainLoad.js";
import { mainLoadFrame } from "../packages/mokly/src/sidecar/storybook-main-messages.js";

import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";

const params = (sourceRoot: string) => ({
  sourceRoot,
  configurationDirectory: ".",
  folder: ".storybook",
  repositoryRoots: [],
  moduleResolution: bundleParams().moduleResolution,
  optional: true,
});

/** A `main.*` that runs `change`, where `at` gives a path of the repository. */
const main = (change: string) => `import fs from "node:fs";
  import childProcess from "node:child_process";
  import { Worker } from "node:worker_threads";
  import path from "node:path";
  const at = (name) => path.join(import.meta.dirname, "..", name);
  ${change}
  export default { stories: ["../specs"] };`;

const process = (change: string) =>
  `childProcess.execFileSync(process.execPath, ["-e", ${JSON.stringify(
    `const fs = require("node:fs"); ${change}`,
  )}], { cwd: at(".") });`;

const thread = (change: string) =>
  `await new Promise((done) => new Worker(${JSON.stringify(
    `const fs = require("node:fs");
     const at = require("node:worker_threads").workerData; ${change}`,
  )}, { eval: true, workerData: at("specs/gen") }).on("exit", done));`;

const remake = `fs.rmSync("specs/gen", { recursive: true });
  fs.mkdirSync("specs/gen/deep", { recursive: true });
  fs.writeFileSync("specs/gen/deep/c.txt", "new");`;

test("A load of main with a process names what changed below the source roots", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "" }),
  );
  const at = (name: string) => path.join(root, name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const load = async (change: string, known?: string[]): Promise<MainLoad> => {
    await fs.rm(at("specs"), { recursive: true, force: true });
    for (const file of ["specs/gen/a.txt", "specs/gen/b.txt", "specs/d.txt"]) {
      await fs.mkdir(path.dirname(at(file)), { recursive: true });
      await fs.writeFile(at(file), "old");
    }
    await fs.writeFile(at(".storybook/main.mjs"), main(change));
    // The clock of the kernel is coarse, and the load compares the time of a change with its start.
    await new Promise((resolve) => setTimeout(resolve, 20));
    sidecar.mainLoads.length = 0;
    await sidecar.call("readStorybook", {
      ...params(root),
      ...(known && { mainFolders: { roots: ["specs"], known } }),
    });
    const found = sidecar.mainLoads[0];
    assert.ok(found, change);
    return found;
  };
  const cases: ReadonlyArray<
    [change: string, written: string[], folders: string[], entries: string[]]
  > = [
    [process(""), [], [], []],
    [
      process(remake),
      ["specs/gen/deep/c.txt"],
      ["specs/gen", "specs/gen/deep"],
      ["specs", "specs/gen", "specs/gen/deep"],
    ],
    [
      thread(`fs.rmSync(at, { recursive: true }); fs.mkdirSync(at);`),
      [],
      ["specs/gen"],
      ["specs", "specs/gen"],
    ],
    [
      process(`fs.rmSync("specs/gen", { recursive: true });`),
      ["specs/gen"],
      [],
      ["specs"],
    ],
    [
      process(`fs.rmSync("specs/gen/a.txt");
        fs.writeFileSync("specs/gen/b.tmp", "new");
        fs.renameSync("specs/gen/b.tmp", "specs/gen/b.txt");`),
      ["specs/gen/a.txt", "specs/gen/b.txt"],
      [],
      ["specs/gen"],
    ],
    [
      process(`fs.mkdirSync("specs/tmp"); fs.rmdirSync("specs/tmp");`),
      [],
      [],
      ["specs"],
    ],
    [
      process(`fs.mkdirSync("specs/node_modules/a", { recursive: true });
        fs.mkdirSync("specs/new");`),
      [],
      ["specs/new"],
      ["specs", "specs/new"],
    ],
    // Only `fs` of this thread changes something, so no walk tells more.
    [`fs.rmSync(at("specs/gen/a.txt"));`, ["specs/gen/a.txt"], [], []],
  ];
  for (const [change, written, folders, entries] of cases) {
    const found = await load(change, ["specs/gen"]);
    const paths = found.written.map((file) => file.path);
    assert.deepEqual(paths.sort(), written, change);
    assert.deepEqual(Object.keys(found.folders).sort(), folders, change);
    assert.deepEqual(Object.keys(found.entries ?? {}).sort(), entries, change);
  }

  const remade = await load(process(remake), ["specs/gen"]);
  assert.deepEqual(remade.found["specs/gen"], ["a.txt", "b.txt"]);
  assert.equal(remade.found["specs/gen/deep/c.txt"], undefined);
  assert.equal(remade.entries?.["specs/gen"]?.found, null);
  const { found: before, left } = remade.entries?.specs ?? {};
  assert.ok(before && left && BigInt(before) < BigInt(left));
  assert.equal(
    String((await fs.stat(at("specs"), { bigint: true })).mtimeNs),
    left,
  );

  const atomic = cases[4]?.[0] ?? "";
  // The state of a file before the load is known only in a folder that an earlier load changed.
  const [unknown, known] = [
    await load(atomic, []),
    await load(atomic, ["specs/gen"]),
  ];
  assert.deepEqual(unknown.found, {});
  assert.deepEqual(Object.keys(known.found).sort(), [
    "specs/gen/a.txt",
    "specs/gen/b.txt",
  ]);
  // Serve does not watch the base, so a request for it names no folders.
  const base = await load(process(remake));
  assert.deepEqual([base.folders, base.written], [{}, []]);
  await sidecar.call("shutdown");
});

test("A load of main names each link to a folder that it made again", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "", "real/a.txt": "a" }),
  );
  const at = (name: string) => path.join(root, name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const run = async (change: string): Promise<MainLoad> => {
    await fs.writeFile(at(".storybook/main.mjs"), main(change));
    sidecar.mainLoads.length = 0;
    await sidecar.call("readStorybook", {
      ...params(root),
      mainFolders: { roots: ["specs"], known: ["specs"] },
    });
    const found = sidecar.mainLoads[0];
    assert.ok(found, change);
    return found;
  };
  const load = async (change: string) => {
    const { folderLinks = {}, found, written } = await run(change);
    assert.deepEqual(written, [], change);
    return { link: folderLinks["specs/lnk"], found: found["specs/lnk"] };
  };
  await fs.mkdir(at("specs"));
  const link = `fs.rmSync(at("specs/lnk"), { recursive: true, force: true });
    fs.symlinkSync(at("real"), at("specs/lnk"), "junction");`;
  const first = await load(link);
  assert.equal(first.found, null);
  assert.ok(first.link?.folder);
  const target = await fs.readlink(at("specs/lnk"));
  assert.equal(first.link.target, target);
  assert.deepEqual(await load(link), { link: first.link, found: first.link });
  const child = process(`const real = require("node:path").resolve("real");
    fs.rmSync("specs/lnk", { recursive: true });
    fs.symlinkSync(real, "specs/lnk", "junction");`);
  assert.deepEqual(await load(child), { link: first.link, found: first.link });

  // Another folder behind the link has another identity.
  await fs.rename(at("real"), at("old"));
  await fs.mkdir(at("real"));
  const replaced = await load(link);
  assert.ok(replaced.link?.folder);
  assert.notEqual(replaced.link.folder, first.link.folder);

  // The next load makes another folder there, which is no edit.
  const made = `fs.rmSync(at("real"), { recursive: true, force: true }); fs.mkdirSync(at("real"));`;
  const removed = `fs.rmSync(at("real"), { recursive: true, force: true });`;
  const linkAfter = (change: string) =>
    run(change).then(({ folderLinks }) => folderLinks?.["specs/lnk"]);
  for (const change of [
    `${made} ${link}`,
    `${link} ${made}`,
    `${made} ${child}`,
  ]) {
    const { folder, ...rest } = (await linkAfter(change)) ?? {};
    assert.deepEqual(rest, { target, made: true }, change);
    assert.deepEqual((await linkAfter(link))?.folder, folder, change);
  }
  assert.deepEqual(await linkAfter(`${link} ${removed}`), {
    target,
    folder: "",
  });

  // An archive tool can set the time of a folder back.
  await fs.mkdir(at("real"));
  const back = process(`const { atime, mtime } = fs.statSync("specs");
    const real = require("node:path").resolve("real");
    fs.rmSync("specs/lnk", { recursive: true });
    fs.symlinkSync(real, "specs/lnk", "junction");
    fs.utimesSync("specs", atime, mtime);`);
  assert.equal((await linkAfter(back))?.target, target);
  await sidecar.call("shutdown");
});

test("A load of main never looks behind a link that leaves the repository", async (context) => {
  const root = await fs.realpath(
    await consumer(context, {
      ".storybook/main.mjs": "",
      "inner/specs/a.txt": "a",
    }),
  );
  const outside = await fs.realpath(
    await consumer(context, { "specs/secret/b.txt": "b" }),
  );
  const at = (name: string) => path.join(root, name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const link = (target: string) => `fs.rmSync("way", { recursive: true });
    fs.symlinkSync(${JSON.stringify(target)}, "way", "junction");`;
  await fs.symlink(at("inner"), at("way"), "junction");
  for (const change of [link(outside), link(outside), link(at("inner"))]) {
    await fs.writeFile(at(".storybook/main.mjs"), main(process(change)));
    sidecar.mainLoads.length = 0;
    await sidecar.call("readStorybook", {
      ...params(root),
      mainFolders: { roots: ["way/specs"], known: ["way/specs"] },
    });
    const text = JSON.stringify(sidecar.mainLoads);
    assert.ok(text.includes('"way"'), "the link itself is named");
    assert.ok(!text.includes("secret"), text);
  }
  await sidecar.call("shutdown");
});

test("A load that changed too much for one frame names only its reads", () => {
  const load: MainLoad = {
    sourceRoot: "/repo",
    inputs: { "a.txt": ["1"] },
    written: [{ path: "b.txt", digest: "2", state: "3" }],
    links: [],
    folders: { gen: ["b.txt"] },
    found: { "b.txt": null },
    folderLinks: { lnk: { target: "gen", folder: "4" } },
    entries: { gen: { found: null, left: "5" } },
  };
  const sent = (limit?: number) =>
    (JSON.parse(mainLoadFrame(load, limit)) as { params: MainLoad }).params;
  assert.deepEqual(sent(), load);
  assert.deepEqual(sent(150), {
    sourceRoot: "/repo",
    inputs: { "a.txt": ["1"] },
    written: [],
    links: [],
    folders: {},
    found: {},
  });
});
