import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleCapture } from "../packages/mokly/src/generated/sidecar/BundleCapture.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import { matureMetadata } from "./helpers/mature_metadata.js";
import {
  link,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";
import { manifest } from "./helpers/ordered_capture.js";

interface Skipped {
  name: string;
  /** Write an entry that esbuild skips at `file`. */
  skip(file: string): Promise<void>;
  /** Put a file with `text` in the place that the entry reaches. */
  replace(file: string, text: string): Promise<void>;
}

const danglingLink: Skipped = {
  name: "a link that reaches nothing",
  // No lookup lists the folder of the target.
  async skip(file) {
    await fs.mkdir(path.join(file, "../away"));
    await fs.symlink(path.join("away", "later.json"), file, "file");
  },
  replace: (file, text) => write(path.join(file, "../away/later.json"), text),
};
const folder: Skipped = {
  name: "a folder",
  skip: (file) => write(path.join(file, "other.txt"), ""),
  async replace(file, text) {
    await fs.rm(file, { recursive: true });
    await write(file, text);
  },
};
const folderLink: Skipped = {
  name: "a link to a folder",
  async skip(file) {
    await fs.mkdir(path.join(file, "../real"));
    await link(path.join(file, "../real"), file);
  },
  async replace(file, text) {
    await fs.rm(file, { recursive: true });
    await write(file, text);
  },
};

interface Place {
  name: string;
  files: Record<string, string>;
  /** The configuration or manifest file that esbuild skips. */
  file: string;
  /** Content that moves the import from the index file to another file. */
  text: string;
}

const main = manifest({ main: "./other.mjs" });
// esbuild reads a target from the real folder of a linked configuration.
const mapped = manifest({
  compilerOptions: { paths: { lib: ["./other.mjs", "../other.mjs"] } },
});
const lib = { "node_modules/lib/index.js": "" };
const places: Place[] = [
  {
    name: "an unused paths folder",
    files: {
      "entry.mjs": 'import "lib";',
      "tsconfig.json": manifest({
        compilerOptions: { paths: { lib: ["./unused", "./used"] } },
      }),
      "unused/other.mjs": "",
      "used/index.js": "",
    },
    file: "unused/package.json",
    text: main,
  },
  {
    name: "an earlier package folder",
    files: {
      ...lib,
      "entry.mjs": 'import "./src/part.mjs";',
      "src/part.mjs": 'import "lib";',
      "src/node_modules/lib/other.mjs": "",
    },
    file: "src/node_modules/lib/package.json",
    text: main,
  },
  {
    name: "a jsconfig.json beside the entry file",
    files: { ...lib, "entry.mjs": 'import "lib";', "other.mjs": "" },
    file: "jsconfig.json",
    text: mapped,
  },
  {
    name: "a jsconfig.json above a module",
    files: {
      ...lib,
      "entry.mjs": 'import "./src/deep/part.mjs";',
      "src/deep/part.mjs": 'import "lib";',
      "src/other.mjs": "",
    },
    file: "src/jsconfig.json",
    text: mapped,
  },
  {
    name: "the base of a configuration",
    files: {
      ...lib,
      "entry.mjs": 'import "lib";',
      "other.mjs": "",
      "tsconfig.json": manifest({ extends: "./base" }),
      "base.json": "{}",
    },
    file: "base",
    text: mapped,
  },
];

async function compiled(root: string, place: Place, capture: BundleCapture) {
  const params = nativeParams(root);
  const compile = () => bundle(params, build, undefined, undefined, capture);
  const { generation, result } = await compile();
  const selected = (names: string[]) =>
    names.some((name) => /other\.mjs$/.test(name));
  assert.ok(!selected(moduleNames(result)));
  return {
    reused: async () =>
      (await reuse([generation], params, capture))?.id === generation.id,
    moved: async () => selected(moduleNames((await compile()).result)),
  };
}

for (const capture of ["full", "serveEdit"] as const)
  for (const place of places)
    for (const entry of [danglingLink, folder, folderLink])
      test(`${capture} reuse ends when a file replaces ${entry.name} in ${place.name}`, async (context) => {
        matureMetadata(context);
        const root = await nativeRoot(context);
        for (const [file, text] of Object.entries(place.files))
          await write(path.join(root, file), text);
        const file = path.join(root, place.file);
        await entry.skip(file);
        const { reused, moved } = await compiled(root, place, capture);
        // A Serve edit records no entry for the link, so it compiles again.
        assert.equal(
          await reused(),
          capture === "full" || entry !== folderLink,
        );
        await entry.replace(file, place.text);
        assert.equal(await reused(), false);
        assert.ok(await moved());
      });

test("a link that reaches nothing in a listed folder keeps the reuse until it reaches a file", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "entry.mjs"), 'import "./part";');
  await write(path.join(root, "part/index.json"), "{}");
  await fs.symlink("later.js", path.join(root, "part/index.js"), "file");
  await fs.symlink("nobody@host.1", path.join(root, ".#entry.mjs"), "file");
  const params = nativeParams(root);
  const { generation, result } = await bundle(params, build);
  assert.ok(moduleNames(result).includes("part/index.json"));
  assert.equal((await reuse([generation], params))?.id, generation.id);
  await write(path.join(root, "part/later.js"), "");
  assert.equal(await reuse([generation], params), undefined);
});

test(
  "a chain of links that only esbuild can follow ends the reuse",
  { skip: process.platform === "win32" },
  async (context) => {
    const root = await nativeRoot(context);
    await write(path.join(root, "entry.mjs"), 'import "./part";');
    await write(path.join(root, "part/index.json"), "{}");
    await write(path.join(root, "chain/end.js"), "");
    let target = "end.js";
    for (let link = 0; link < 50; link += 1) {
      const next = `link-${link}.js`;
      await fs.symlink(target, path.join(root, "chain", next));
      target = next;
    }
    const index = path.join(root, "part/index.js");
    await fs.symlink("absent.js", index);
    const params = nativeParams(root);
    const { generation } = await bundle(params, build);
    assert.equal((await reuse([generation], params))?.id, generation.id);
    await fs.unlink(index);
    await fs.symlink(path.join("../chain", target), index);
    assert.equal(await reuse([generation], params), undefined);
  },
);

for (const entry of [folder, danglingLink])
  test(`an edit that leaves ${entry.name} after the compile carries no marker`, async (context) => {
    const changed = matureMetadata(context);
    const root = await nativeRoot(context);
    const file = path.join(root, "src/jsconfig.json");
    await write(path.join(root, "entry.mjs"), 'import "./src/part.mjs";');
    await write(path.join(root, "src/part.mjs"), 'import "lib";');
    await write(path.join(root, "src/other.mjs"), "");
    await write(path.join(root, "node_modules/lib/index.js"), "");
    await write(file, mapped);
    const compile = (async (options) => {
      const result = await build(options);
      await fs.rm(file);
      await entry.skip(file);
      changed(path.dirname(file), file);
      return result;
    }) as typeof build;
    const { result } = await bundle(
      nativeParams(root),
      compile,
      undefined,
      undefined,
      "serveEdit",
    );
    assert.ok(moduleNames(result).includes("src/other.mjs"));
    assert.equal(result.compiled.reuseEvidence.uncaptured, undefined);
  });

for (const capture of ["full", "serveEdit"] as const)
  test(`${capture} reuse ends when the link above a skipped manifest gets another target`, async (context) => {
    matureMetadata(context);
    const root = await nativeRoot(context);
    await write(path.join(root, "entry.mjs"), 'import "lib";');
    await write(
      path.join(root, "tsconfig.json"),
      manifest({
        compilerOptions: { paths: { lib: ["./linked", "./used"] } },
      }),
    );
    await write(path.join(root, "used/index.js"), "");
    await write(path.join(root, "old/package.json/other.txt"), "");
    await write(path.join(root, "new/index.js"), "");
    const linked = path.join(root, "linked");
    await link(path.join(root, "old"), linked);
    const params = nativeParams(root);
    const run = () => bundle(params, build, undefined, undefined, capture);
    const { generation, result } = await run();
    assert.ok(moduleNames(result).includes("used/index.js"));
    await fs.rm(linked);
    await link(path.join(root, "new"), linked);
    assert.equal(await reuse([generation], params, capture), undefined);
    assert.ok(moduleNames((await run()).result).includes("new/index.js"));
  });

test(
  "full evidence is incomplete when a link that reaches nothing has a second spelling",
  { skip: process.platform !== "linux" },
  async (context) => {
    const root = await nativeRoot(context);
    await write(path.join(root, "entry.mjs"), 'import "./part";');
    await write(path.join(root, "part/index.js"), "");
    await fs.symlink("absent.js", path.join(root, "part/INDEX.JS"));
    await write(path.join(root, "part/index.json"), "{}");
    const { result } = await bundle(nativeParams(root), build);
    assert.equal(result.compiled.reuseEvidence.complete, false);
  },
);
