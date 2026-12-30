import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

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

const child = `const { execFileSync } = await import("node:child_process");
  fs.readFileSync(at("gen/a.txt"));
  execFileSync(process.execPath, ["-e", "const fs = require('node:fs');"
    + "fs.rmSync('gen', { recursive: true }); fs.mkdirSync('gen'); fs.writeFileSync('gen/a.txt', 'new')",
  ], { cwd: at(".") });`;

test("Each load of main names the folders that it made and what it found there", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "" }),
  );
  const at = (name: string) => path.join(root, name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const remove = `fs.rmSync(at("gen"), { recursive: true });`;
  const make = `fs.mkdirSync(at("gen/deep"), { recursive: true });
    fs.writeFileSync(at("gen/deep/a.txt"), "new");`;
  const template = `const merge = { recursive: true };
    fs.mkdirSync(at("copy/new"), merge);
    fs.writeFileSync(at("copy/a.txt"), "new");
    fs.writeFileSync(at("copy/new/c.txt"), "new");`;
  // The names in each folder after the load, the names in "gen" that the load found, and the files.
  const cases: ReadonlyArray<
    [
      change: string,
      folders: Record<string, string[]>,
      found: string[] | null | undefined,
      written: string[],
      links?: string[],
    ]
  > = [
    [`fs.readFileSync(at("gen/a.txt"));`, {}, undefined, []],
    [`fs.mkdirSync(at("gen"), { recursive: true });`, {}, undefined, []],
    [remove, {}, ["a.txt", "b.txt"], ["gen"]],
    [
      `${remove} ${make}`,
      { gen: ["deep"], "gen/deep": ["a.txt"] },
      ["a.txt", "b.txt"],
      ["gen/a.txt", "gen/b.txt", "gen/deep/a.txt"],
    ],
    [
      `fs.rmSync(at("gen/b.txt")); ${remove} ${make} fs.rmSync(at("gen/deep/a.txt"));`,
      { gen: ["deep"], "gen/deep": [] },
      ["a.txt", "b.txt"],
      ["gen/a.txt", "gen/b.txt", "gen/deep/a.txt"],
    ],
    [
      `${remove} ${make} ${remove} fs.mkdirSync(at("gen"));`,
      { gen: [] },
      ["a.txt", "b.txt"],
      ["gen/a.txt", "gen/b.txt", "gen/deep"],
    ],
    [
      `fs.mkdirSync(at("tmp/")); fs.writeFileSync(at("tmp/c.txt"), "new"); ${remove}
        fs.renameSync(at("tmp/"), at("gen/"));`,
      { gen: ["c.txt"] },
      ["a.txt", "b.txt"],
      ["gen/a.txt", "gen/b.txt", "gen/c.txt", "tmp"],
    ],
    [
      `const tmp = fs.mkdtempSync(at("tmp-")); ${remove} fs.renameSync(tmp, at("gen"));
        await new Promise((done) => fs.createWriteStream(at("gen/c.txt")).end("new", done));`,
      { gen: ["c.txt"] },
      ["a.txt", "b.txt"],
      ["gen/a.txt", "gen/b.txt", "gen/c.txt", "tmp-"],
    ],
    [
      `fs.cpSync(at("gen"), at("copy/deep"), { recursive: true });`,
      { copy: ["deep"], "copy/deep": ["a.txt", "b.txt"] },
      undefined,
      ["copy/deep/a.txt", "copy/deep/b.txt"],
    ],
    [
      `fs.cpSync(at("gen"), at("copy/deep"), { recursive: true });
        fs.rmSync(at("copy"), { recursive: true });`,
      {},
      undefined,
      ["copy"],
    ],
    // A copy into a folder with files changes only the files that it writes or that the load read.
    [
      `${template} fs.cpSync(at("copy"), at("gen"), { ...merge, force: false });`,
      { copy: ["a.txt", "new"], "copy/new": ["c.txt"], "gen/new": ["c.txt"] },
      undefined,
      ["copy/a.txt", "copy/new/c.txt", "gen/new/c.txt"],
    ],
    [
      `${template} fs.readFileSync(at("gen/a.txt"));
        fs.cpSync(at("copy"), at("gen"), { ...merge, force: false });`,
      { copy: ["a.txt", "new"], "copy/new": ["c.txt"], "gen/new": ["c.txt"] },
      undefined,
      ["copy/a.txt", "copy/new/c.txt", "gen/a.txt", "gen/new/c.txt"],
    ],
    [
      `${template} await fs.promises.cp(at("copy"), at("gen"), merge);`,
      { copy: ["a.txt", "new"], "copy/new": ["c.txt"], "gen/new": ["c.txt"] },
      undefined,
      ["copy/a.txt", "copy/new/c.txt", "gen/a.txt", "gen/new/c.txt"],
    ],
    [
      `fs.symlinkSync(at("gen/b.txt"), at("gen/link"));`,
      {},
      undefined,
      ["gen/link"],
      ["gen/link"],
    ],
    [
      `${remove} await new Promise((done) => fs.mkdir(at("gen"), done));
        await fs.promises.mkdir(at("gen/deep")); throw new Error("x");`,
      { gen: ["deep"], "gen/deep": [] },
      ["a.txt", "b.txt"],
      ["gen/a.txt", "gen/b.txt"],
    ],
    [child, { gen: ["a.txt"] }, undefined, ["gen/a.txt"]],
  ];
  for (const [change, folders, found, written, links = []] of cases) {
    for (const folder of ["gen", "copy", "tmp"])
      await fs.rm(at(folder), { recursive: true, force: true });
    await fs.mkdir(at("gen"));
    await fs.writeFile(at("gen/a.txt"), "old");
    await fs.writeFile(at("gen/b.txt"), "old");
    await fs.writeFile(
      at(".storybook/main.mjs"),
      `import fs from "node:fs"; import path from "node:path";
      const at = (name) => path.join(import.meta.dirname, "..") + path.sep + name;
      ${change}
      export default { stories: ["../specs"] };`,
    );
    sidecar.mainLoads.length = 0;
    await sidecar.call("readStorybook", params(root));
    const load = sidecar.mainLoads[0];
    assert.ok(load, change);
    assert.deepEqual(load.folders, folders, change);
    assert.deepEqual(load.found.gen, found, change);
    // Each other path is new, also when a call named only a folder above it.
    const changed = load.written.map((file) => file.path);
    for (const name of [...changed, ...Object.keys(load.folders)])
      if (change !== child && !/^gen(\/[ab]\.txt)?$/.test(name))
        assert.equal(load.found[name], null, `${name} ${change}`);
    // Node can remove a folder with one call for each path below it.
    const names = changed
      .filter((name) => !changed.includes(path.dirname(name)))
      .map((name) => name.replace(/-.*/, "-"));
    assert.deepEqual(names.sort(), written, change);
    assert.deepEqual(load.links, links, change);
  }
  await sidecar.call("shutdown");
});

test("A new file of a person in a folder that main changes is no change of the load", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "", "from/b.txt": "b" }),
  );
  const at = (name: string) => path.join(root, name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  for (const change of [
    `await person(); fs.writeFileSync(at("gen/b.txt"), "");`,
    // The copy of a folder runs while the person saves.
    `await fs.promises.cp(at("from"), at("gen"), {
      recursive: true,
      filter: (file) => (file.endsWith("b.txt") ? person() : true),
    });`,
  ]) {
    await fs.rm(at("gen"), { recursive: true, force: true });
    await fs.writeFile(
      at(".storybook/main.mjs"),
      `import fs from "node:fs";
      const at = (name) => new URL("../" + name, import.meta.url);
      const person = async () => {
        while (!fs.existsSync(at("gen/person.txt")))
          await new Promise((resolve) => setTimeout(resolve, 10));
        return true;
      };
      fs.mkdirSync(at("gen"));
      fs.writeFileSync(at("gen/a.txt"), "");
      ${change}
      export default { stories: ["../specs"] };`,
    );
    sidecar.mainLoads.length = 0;
    const reply = sidecar.call("readStorybook", params(root));
    while (!(await fs.stat(at("gen/a.txt")).catch(() => undefined)))
      await new Promise((resolve) => setTimeout(resolve, 10));
    await fs.writeFile(at("gen/person.txt"), "");
    await reply;
    const load = sidecar.mainLoads[0];
    assert.deepEqual(load?.folders, { gen: ["a.txt", "b.txt"] }, change);
    const written = load.written.map((file) => file.path).sort();
    assert.deepEqual(written, ["gen/a.txt", "gen/b.txt"], change);
  }
  await sidecar.call("shutdown");
});
