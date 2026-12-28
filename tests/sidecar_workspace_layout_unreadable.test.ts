import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  moduleNames,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const layout = JSON.stringify({
  compilerOptions: {
    outDir: "${configDir}/dist",
    rootDir: "${configDir}/other",
  },
});
const installed = "node_modules/layouts";
const pkg = "packages/widget";

interface Reference {
  name: string;
  extends: string;
  files?: Record<string, string>;
  /** Each link and its target, from the folder that holds the repository. */
  links?: Record<string, string>;
  /** Files without read permission. */
  denied?: string[];
  /** A folder that gives access to its files, but no list of them. */
  unlisted?: string;
  /** Whether the evidence cannot cover the reference. */
  incomplete?: boolean;
}

const references: Reference[] = [
  { name: "a package that is not installed", extends: "layouts" },
  {
    name: "a file that its installed package does not hold",
    extends: "layouts/missing",
    files: { [`${installed}/package.json`]: "{}" },
  },
  { name: "a missing relative file", extends: "./missing.json" },
  { name: "a relative path outside the repository", extends: "../../../out/a" },
  {
    name: "a package linked to a folder outside the repository",
    extends: "layouts/base.json",
    files: { "../out/base.json": layout },
    links: { [`repo/${installed}`]: "out" },
  },
  {
    name: "a missing file of a package outside the repository",
    extends: "layouts/missing",
    files: { "../out/base.json": layout },
    links: { [`repo/${installed}`]: "out" },
  },
  {
    name: "a package in a node_modules folder outside the repository",
    extends: "layouts/missing",
    files: { "../out/layouts/base.json": layout },
    links: { [`repo/${pkg}/node_modules`]: "out" },
  },
  {
    name: "a link that leads to itself",
    extends: "layouts/base.json",
    links: { [`repo/${installed}`]: `repo/${installed}` },
    incomplete: true,
  },
  {
    name: "an installed file without read permission",
    extends: "layouts/base.json",
    files: { [`${installed}/base.json`]: layout },
    denied: [`${installed}/base.json`],
    incomplete: true,
  },
];

const readable: Reference[] = [
  ...[
    {
      name: "of this package",
      extends: "./config/base",
      folder: `${pkg}/config`,
    },
    {
      name: "of an installed package",
      extends: "layouts/base",
      folder: installed,
    },
  ].map(({ name, extends: base, folder }) => ({
    name: `an unlisted folder ${name} beside the file`,
    extends: base,
    files: {
      [`${pkg}/package.json`]:
        '{"name":"widget","exports":"./compiled/value.js"}',
      [`${pkg}/compiled/value.js`]: 'export const value = "Built";',
      [`${folder}/base.json`]: layout
        .replace("dist", "compiled")
        .replace("other", "src"),
      [`${folder}/base/notes.txt`]: "",
    },
    unlisted: `${folder}/base`,
    incomplete: true,
  })),
  {
    name: "an exports target of an installed package",
    extends: "layouts/base",
    files: {
      [`${installed}/package.json`]: '{"exports":{"./base":"./base.json"}}',
      [`${installed}/base.json`]: layout.replace("other", "src"),
    },
  },
  {
    name: "the tsconfig field of a linked workspace package",
    extends: "layouts",
    files: {
      "packages/layouts/package.json": '{"tsconfig":"./base.json"}',
      "packages/layouts/base.json": layout.replace("other", "src"),
    },
    links: { [`repo/${installed}`]: "repo/packages/layouts" },
  },
  {
    name: "the exports target of a linked workspace package",
    extends: "layouts",
    files: {
      "packages/layouts/package.json": '{"exports":"./base.json"}',
      "packages/layouts/base.json": layout.replace("other", "src"),
    },
    links: { [`repo/${installed}`]: "repo/packages/layouts" },
  },
];

for (const capture of ["serveEdit", "full"] as const)
  for (const reference of [...references, ...readable].filter(
    ({ denied, unlisted }) =>
      !(denied ?? unlisted) || process.platform !== "win32",
  ))
    test(`a ${capture} bundle keeps the source and its reuse with ${reference.name}`, async (context) => {
      const parent = await nativeRoot(context);
      const root = path.join(parent, "repo");
      const files = {
        "entry.mjs": 'export {value} from "widget";',
        [`${pkg}/package.json`]:
          '{"name":"widget","exports":"./dist/value.js"}',
        [`${pkg}/tsconfig.json`]: JSON.stringify({
          extends: reference.extends,
        }),
        [`${pkg}/src/value.ts`]: 'export const value = "Source";',
        ...reference.files,
      };
      for (const [file, text] of Object.entries(files))
        await write(path.join(root, file), text);
      await link(path.join(root, pkg), path.join(root, "node_modules/widget"));
      for (const [from, to] of Object.entries(reference.links ?? {}))
        await link(path.join(parent, to), path.join(parent, from));
      for (const file of reference.denied ?? [])
        await fs.chmod(path.join(root, file), 0);
      const unlisted =
        reference.unlisted && path.join(root, reference.unlisted);
      if (unlisted) await fs.chmod(unlisted, 0o111);

      const params = nativeParams(root, {}, { dependencyRoot: root });
      const run = async () => {
        const first = await bundle(
          params,
          build,
          undefined,
          undefined,
          capture,
        );
        return {
          first,
          kept: await reuse([first.generation], params, capture),
        };
      };
      const { first, kept } = await run().finally(async () => {
        if (unlisted) await fs.chmod(unlisted, 0o700);
      });
      assert.deepEqual(moduleNames(first.result).sort(), [
        "entry.mjs",
        `${pkg}/src/value.ts`,
      ]);
      assert.equal(
        kept?.runtimeKey,
        reference.incomplete ? undefined : first.result.compiled.runtimeKey,
      );
    });

test("a shared layout that replaces a link outside the repository ends the reuse", async (context) => {
  const parent = await nativeRoot(context);
  const root = path.join(parent, "repo");
  for (const [file, text] of [
    ["entry.mjs", 'export {value} from "widget";'],
    [`${pkg}/package.json`, '{"name":"widget","exports":"./dist/value.js"}'],
    [`${pkg}/tsconfig.json`, '{"extends":"layouts/base.json"}'],
    [`${pkg}/src/value.ts`, 'export const value = "Source";'],
    [`${pkg}/other/value.ts`, 'export const value = "Other";'],
    ["../out/base.json", layout],
  ] as const)
    await write(path.join(root, file), text);
  await link(path.join(root, pkg), path.join(root, "node_modules/widget"));
  await link(path.join(parent, "out"), path.join(root, installed));

  const params = nativeParams(root, {}, { dependencyRoot: root });
  const compile = () =>
    bundle(params, build, undefined, undefined, "serveEdit");
  const first = await compile();
  await fs.rm(path.join(root, installed), { recursive: true });
  await write(path.join(root, installed, "base.json"), layout);
  assert.equal(
    (await reuse([first.generation], params, "serveEdit"))?.runtimeKey,
    undefined,
  );
  assert.deepEqual(moduleNames((await compile()).result).sort(), [
    "entry.mjs",
    `${pkg}/other/value.ts`,
  ]);
});
