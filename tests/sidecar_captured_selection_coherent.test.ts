import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import type { BundleParams } from "../packages/mokly/src/generated/sidecar/BundleParams.js";
import type { PhysicalEntry } from "../packages/mokly/src/generated/sidecar/PhysicalEntry.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { CapturedFiles } from "../packages/mokly/src/sidecar/captured-files.js";
import { reuse } from "../packages/mokly/src/sidecar/compiled.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

interface Project {
  name: string;
  files: (root: string) => Record<string, string>;
  links?: Record<string, string>;
  /** The module that esbuild selects, and a file that looks like an earlier one. */
  selected: string;
  passed: string;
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
    passed: "dual/module.mjs",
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
    passed: "dual/module.mjs",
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
    const files = {
      [project.selected]: "",
      [project.passed]: "",
      ...project.files(root),
    };
    for (const [file, contents] of Object.entries(files))
      await write(path.join(root, file), contents);
    for (const [file, target] of Object.entries(project.links ?? {}))
      await link(path.join(root, target), path.join(root, file));
    const params = nativeParams(root, {}, project.resolution);
    const { generation, result } = await bundle(params, build);
    const modules = result.modules.map((module) => module.path);
    assert.ok(modules.includes(project.selected), modules.join());
    assert.ok(!modules.includes(project.passed), modules.join());
    assert.equal(result.compiled.reuseEvidence.complete, true);
    assert.equal((await reuse([generation], params))?.id, generation.id);
  });

test("two entries of one name in another letter case prove no file", () => {
  const directory = path.resolve("project");
  const file = path.join(directory, "value.ts");
  const entry = { name: "value.ts", kind: "file", target: null } as const;
  const files = (...entries: PhysicalEntry[]) =>
    new CapturedFiles({
      directories: new Map(),
      inputs: new Map(),
      walkedKind: () => "file",
      walkedEntries: () => ({ directory, entries }),
    }).file(file);
  assert.deepEqual(files(entry), { entry: file, target: file });
  assert.equal(files({ ...entry, name: "Value.ts" }), undefined);
  assert.equal(
    files(entry, { ...entry, name: "Value.ts", kind: "directory" }),
    undefined,
  );
});
