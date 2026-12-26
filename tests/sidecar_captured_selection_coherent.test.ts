import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { CapturedFiles } from "../packages/mokly/src/sidecar/captured-files.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";
import { PathSpellings } from "../packages/mokly/src/sidecar/path-spellings.js";
import { PhysicalInputs } from "../packages/mokly/src/sidecar/physical-inputs.js";

import {
  assertFullPathResult,
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

interface Project {
  name: string;
  files: (root: string) => Record<string, string>;
  links?: Record<string, string>;
  selected: string;
  /** A file that looks like an earlier one. */
  passed?: string;
  /** Another module that the full path selects. */
  also?: string;
  resolution?: Partial<BundleParams["moduleResolution"]>;
}

const paths = (targets: Record<string, string[]>) =>
  JSON.stringify({ compilerOptions: { paths: targets } });

const projects: Project[] = [
  {
    name: "a stylesheet beside a style import before a paths target",
    files: () => ({
      "entry.mjs": 'import "./styles/main.style";',
      "styles/main.style": '@import "theme";',
      "tsconfig.json": paths({ theme: ["./shared/theme", "./styles/theme"] }),
    }),
    selected: "styles/theme.style",
    passed: "shared/theme.style",
    resolution: {
      loaders: { ".style": "css" },
      resolveExtensions: [".style", ".js"],
    },
  },
  {
    name: "an index link that a require shares with an import",
    files: () => ({
      "entry.mjs": 'import "./dual"; require("./dual");',
      "dual/package.json": '{"module":"module.mjs"}',
    }),
    links: { "dual/index.js": "dual/main.cjs" },
    selected: "dual/main.cjs",
    also: "dual/module.mjs",
  },
  {
    name: "an index link that only the module file imports",
    files: () => ({
      "entry.mjs": 'import "./dual";',
      "dual/package.json": '{"module":"module.mjs"}',
      "dual/module.mjs": 'export { default } from "./main.cjs";',
    }),
    links: { "dual/index.js": "dual/main.cjs" },
    selected: "dual/main.cjs",
    also: "dual/module.mjs",
  },
  {
    name: "a package name as a paths target without a baseUrl",
    files: () => ({
      "entry.mjs": 'import "@app/feature";',
      "tsconfig.json": paths({ "@app/feature": ["first", "./fallback"] }),
    }),
    selected: "fallback.ts",
    passed: "first.ts",
  },
  {
    name: "a wildcard paths target without a baseUrl that an absolute path fills",
    files: (root) => ({
      "entry.mjs": `import ${JSON.stringify(`${root.replaceAll("\\", "/")}/original.js`)};`,
      "tsconfig.json": paths({
        "*/original.js": ["*/original.js", "./override.js"],
      }),
    }),
    selected: "override.js",
    passed: "original.js",
  },
  {
    name: "a folder path below an absolute paths target",
    files: () => ({
      "entry.mjs": 'import "@/area/";',
      "tsconfig.json": paths({ "@/*": ["${configDir}/*"] }),
    }),
    selected: "area/index.js",
    passed: "area.ts",
  },
  ...["/.", "/part/.."].map((tail) => ({
    name: `an absolute folder path that ends in ${tail}`,
    files: (root: string) => ({
      "entry.mjs": `import ${JSON.stringify(`${root.replaceAll("\\", "/")}/area${tail}`)};`,
      "area/part/other.js": "",
    }),
    selected: "area/index.js",
    passed: "area.ts",
  })),
];

for (const project of projects)
  test(`${project.name} keeps the reuse of an unchanged project`, async (context) => {
    const root = await nativeRoot(context);
    const { selected, passed, also } = project;
    const files = {
      [selected]: "",
      ...(passed && { [passed]: "" }),
      ...(also && { [also]: "" }),
      ...project.files(root),
    };
    for (const [file, contents] of Object.entries(files))
      await write(path.join(root, file), contents);
    for (const [file, target] of Object.entries(project.links ?? {}))
      await link(path.join(root, target), path.join(root, file), "file");
    const params = nativeParams(root, {}, project.resolution);
    const { generation, result } = await bundle(params, build);
    const modules = result.modules.map((module) => module.path);
    assert.ok(modules.includes(selected), modules.join());
    assert.ok(!passed || !modules.includes(passed), modules.join());
    assert.ok(!also || modules.includes(also), modules.join());
    if (also) await assertFullPathResult(params, result);
    assert.equal(result.compiled.reuseEvidence.complete, true);
    assert.equal((await reuse([generation], params))?.id, generation.id);
  });

test("an entry in another letter case proves no file", async (context) => {
  const root = await nativeRoot(context);
  const captured = (file: string) => {
    const inputs = new PhysicalInputs(
      undefined,
      undefined,
      new PathSpellings(),
    );
    inputs.exactFile(file);
    return new CapturedFiles(inputs).file(file);
  };
  const plain = path.join(root, "plain.ts");
  await write(plain, "");
  assert.deepEqual(captured(plain), { entry: plain, target: plain });
  const file = path.join(root, "value.ts");
  await write(path.join(root, "Value.ts/other.ts"), "");
  assert.equal(captured(file), undefined);
  // Only a file system that separates letter case holds both entries.
  if (!existsSync(file)) await write(file, "");
  assert.equal(captured(file), undefined);
});
