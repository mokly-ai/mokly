import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { MainLoad } from "../packages/mokly/src/generated/sidecar/MainLoad.js";

import { consumer } from "./helpers/mokly_serve.js";
import { bundleParams, startSidecar } from "./helpers/sidecar.js";
import { write } from "./helpers/static_changes.js";

/** A `main.*` that runs `change` in a process at the root of the repository. */
const main = (
  change: string,
) => `import { execFileSync } from "node:child_process";
  const change = ${JSON.stringify(`const fs = require("node:fs"); ${change}`)};
  execFileSync(process.execPath, ["-e", change], { cwd: import.meta.dirname + "/.." });
  export default { stories: ["../specs"] };`;

const save = (file: string) => `fs.writeFileSync("${file}", "new");`;

test("A load of main with a process names what changed at the paths of the request", async (context) => {
  const files = [
    "specs/a.txt",
    "specs/b.txt",
    "ruled/gen/c.txt",
    "ruled/d.txt",
    "ruled/kept/e.txt",
  ];
  const root = await fs.realpath(
    await consumer(context, { ".storybook/main.mjs": "" }),
  );
  const outside = await fs.realpath(
    await consumer(context, { "secret/f.txt": "old" }),
  );
  const at = (name: string) => path.join(root, name);
  const sidecar = startSidecar(context, root);
  await sidecar.call("hello");
  const load = async (
    change: string,
    paths: string[],
    roots: string[] = ["specs"],
  ) => {
    for (const folder of ["specs", "ruled"])
      await fs.rm(at(folder), { recursive: true, force: true });
    for (const file of files) {
      await write(root, file, "old");
      // A program can set a whole second exactly.
      await fs.utimes(at(file), 1_700_000_000, 1_700_000_000);
    }
    await fs.symlink(outside, at("ruled/way"), "junction");
    await fs.writeFile(at(".storybook/main.mjs"), main(change));
    await new Promise((resolve) => setTimeout(resolve, 20));
    sidecar.mainLoads.length = 0;
    await sidecar.call("readStorybook", {
      sourceRoot: root,
      configurationDirectory: ".",
      folder: ".storybook",
      repositoryRoots: [],
      moduleResolution: bundleParams().moduleResolution,
      optional: true,
      mainFolders: { roots, known: [], paths },
    });
    const found = sidecar.mainLoads[0];
    assert.ok(found, change);
    assert.equal(found.helped, true);
    return found;
  };
  const cases: ReadonlyArray<
    [
      change: string,
      paths: string[],
      written: string[],
      folders: string[],
      entries: string[],
    ]
  > = [
    [save("specs/a.txt") + save("specs/b.txt"), [], [], [], []],
    [
      save("specs/a.txt") + save("specs/b.txt"),
      ["specs/a.txt"],
      ["specs/a.txt"],
      [],
      [],
    ],
    ["", ["specs/a.txt", "ruled/d.txt", "ruled/gen", "gone/x.txt"], [], [], []],
    // A program can set the time of a file back.
    [
      `const { atime, mtime } = fs.statSync("ruled/d.txt");
        ${save("ruled/d.txt")} fs.utimesSync("ruled/d.txt", atime, mtime);`,
      ["ruled/d.txt"],
      ["ruled/d.txt"],
      [],
      [],
    ],
    [
      `fs.rmSync("ruled/gen", { recursive: true }); fs.mkdirSync("ruled/gen");
        ${save("ruled/gen/c.txt")}`,
      ["ruled/gen"],
      ["ruled/gen/c.txt"],
      ["ruled/gen"],
      ["ruled", "ruled/gen"],
    ],
    [
      `fs.rmSync("ruled/gen", { recursive: true }); fs.mkdirSync("ruled/gen");
        ${save("ruled/gen/c.txt")}`,
      ["ruled/gen/c.txt"],
      ["ruled/gen/c.txt"],
      [],
      ["ruled/gen"],
    ],
    // A new name beside a path counts, and a new folder there does not.
    [
      `${save("ruled/tmp")} fs.rmSync("ruled/tmp"); ${save("ruled/new")}
        fs.mkdirSync("ruled/folder"); ${save("ruled/kept/e.txt")}`,
      ["ruled/d.txt"],
      ["ruled/new"],
      [],
      ["ruled"],
    ],
    [
      `fs.mkdirSync("ruled/folder"); fs.mkdirSync("ruled/gen/deep");`,
      ["ruled"],
      [],
      ["ruled/folder"],
      ["ruled", "ruled/folder"],
    ],
    [
      `fs.rmSync("ruled", { recursive: true });`,
      ["ruled/gen/c.txt", "ruled/d.txt"],
      ["ruled", "ruled/d.txt", "ruled/gen/c.txt"],
      [],
      [],
    ],
  ];
  for (const [change, paths, written, folders, entries] of cases) {
    const found = await load(change, paths);
    const label = `${change} ${paths.join()}`;
    const names = found.written.map((file) => file.path);
    assert.deepEqual(names.sort(), written, label);
    assert.deepEqual(Object.keys(found.folders).sort(), folders, label);
    assert.deepEqual(Object.keys(found.entries ?? {}).sort(), entries, label);
  }

  // The folder of the path also leads to a source root.
  const names = (load: MainLoad) => load.written.map(({ path }) => path).sort();
  const change = `fs.rmSync("ruled/d.txt"); ${save("ruled/new")}`;
  for (const paths of [["ruled/d.txt"], ["ruled"]])
    assert.deepEqual(names(await load(change, paths, ["ruled/kept"])), [
      "ruled/d.txt",
      "ruled/new",
    ]);

  const [file] = (await load(save("ruled/d.txt"), ["ruled/d.txt"])).written;
  assert.equal(
    file?.digest,
    createHash("sha256").update("new").digest("hex"),
    "Serve compares the text of two loads",
  );
  const behind = await load(save("ruled/way/secret/f.txt"), [
    "ruled/way/secret/f.txt",
  ]);
  assert.deepEqual(behind.written, [], "the link leaves the repository");
  await sidecar.call("shutdown");
});
