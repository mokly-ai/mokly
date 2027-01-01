import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { MainLoad } from "../packages/mokly/src/generated/sidecar/MainLoad.js";
import { pathContent } from "../packages/mokly/src/sidecar/storybook-main-folders.js";
import { mainLoadFrame } from "../packages/mokly/src/sidecar/storybook-main-messages.js";
import { MainReads } from "../packages/mokly/src/sidecar/storybook-main-reads.js";
import { changedFolders } from "../packages/mokly/src/sidecar/storybook-main-walk-changes.js";
import { walkFolders } from "../packages/mokly/src/sidecar/storybook-main-walk.js";

import { consumer } from "./helpers/mokly_serve.js";

test("A link that a person changes after the call of a load stays as the load left it", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { "real/a.txt": "a", "other/a.txt": "a" }),
  );
  const [real, other, link] = ["real", "other", "lnk"].map((name) =>
    path.join(root, name),
  ) as [string, string, string];
  await fs.symlink(real, link, "junction");
  const reads = new MainReads();
  reads.add({ kind: "write", files: [real, link] });
  const contents = new Map(
    [real, link].map((file) => [file, pathContent(file)!] as const),
  );
  reads.add({ kind: "left", contents });
  const target = await fs.readlink(link);
  const left = await reads.load(root);
  assert.equal(left.folderLinks?.lnk?.target, target);
  await fs.rm(link, { recursive: true });
  await fs.symlink(other, link, "junction");
  assert.deepEqual((await reads.load(root)).folderLinks, left.folderLinks);
});

test("A folder that changes in one step of the clock is compared again", async (context) => {
  const root = await fs.realpath(
    await consumer(context, { "specs/a.txt": "a", "specs/b.txt": "b" }),
  );
  const [specs, a, b] = ["specs", "specs/a.txt", "specs/b.txt"].map((name) =>
    path.join(root, name),
  ) as [string, string, string];
  const walk = walkFolders(root, {
    roots: [specs],
    known: [],
    paths: [],
  });
  await fs.rm(a);
  const later = new Date(Date.now() + 60_000);
  await fs.utimes(specs, later, later);
  const changes = changedFolders(walk, root, 0);
  rmSync(b);
  assert.deepEqual([...(await changes).contents.keys()].sort(), [a, b]);
});

test("A look at the paths of a request names each change there and no other path", async (context) => {
  const kept = { "ruled/a.txt": "a", "ruled/b.txt": "b", "ruled/c.txt": "c" };
  const root = await fs.realpath(await consumer(context, kept));
  const at = (name: string) => path.join(root, name);
  // The link leads to the folder that all test files share, and this test writes there.
  await fs.unlink(at("node_modules"));
  const changed = async (paths: string[], change: () => Promise<unknown>) => {
    // The clock of another computer can be ahead.
    const later = new Date(Date.now() + 60_000);
    for (const file of Object.keys(kept))
      await fs.utimes(at(file), later, later);
    const request = { roots: [], known: [], paths: paths.map(at) };
    const walk = walkFolders(root, request);
    const started = Date.now();
    await change();
    const { contents } = await changedFolders(walk, root, started);
    return [...contents.keys()].map((file) => path.relative(root, file)).sort();
  };
  const save = async (file: string) => {
    await fs.mkdir(path.dirname(at(file)), { recursive: true });
    await fs.writeFile(at(file), "new");
  };
  const names = (...files: string[]) => files.map(path.normalize);
  assert.deepEqual(
    await changed(["ruled", "ruled/a.txt"], async () => {
      await save("ruled/a.txt");
      await save("ruled/new");
    }),
    names("ruled/a.txt", "ruled/new"),
    "nothing changed the other files",
  );
  assert.deepEqual(
    await changed(["ruled/a.txt"], async () => {
      await fs.rm(at("ruled"), { recursive: true });
      for (const file of Object.keys(kept)) await save(file);
    }),
    names("ruled/a.txt"),
    "Serve did not name the folder",
  );
  assert.deepEqual(
    await changed(["", "gone/deep/x.txt"], async () => {
      await save("made/x.txt");
      await save("gone/deep/x.txt");
      await save("node_modules/x.txt");
    }),
    names("gone", "gone/deep", "gone/deep/x.txt", "made", "made/x.txt"),
    "the repository can hold a new folder",
  );
  assert.deepEqual(
    await changed(["other/deep/x.txt"], () => save("other/deep/x.txt")),
    names("other/deep/x.txt"),
    "the folder of the path is new",
  );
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
