import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { build } from "esbuild";

import { BaseCopies } from "../packages/mokly/src/sidecar/base-copies.js";
import { bundle } from "../packages/mokly/src/sidecar/bundle.js";
import { matchedFiles } from "../packages/mokly/src/sidecar/template-imports.js";

import {
  link,
  nativeParams,
  nativeRoot,
  write,
} from "./helpers/native_resolution.js";

const files = [
  "a.js",
  "b.js",
  "l/a.js",
  "l/b.js",
  "l/b.min.js",
  "l/c+d.js",
  "l/data.json",
  "l/m/a.js",
  "l/m/n/a.js",
  "../up/a.js",
];

/** The files that esbuild bundles for a template import, by the keys of its table. */
const patterns: ReadonlyArray<readonly [string, readonly string[]]> = [
  ["./${n}.js", files.filter((file) => /^[^.].*js$/.test(file))],
  [
    "./l/${n}.js",
    ["a.js", "b.js", "b.min.js", "c+d.js", "m/a.js", "m/n/a.js"].map(
      (file) => `l/${file}`,
    ),
  ],
  ["./l/b${n}.js", ["l/b.js", "l/b.min.js"]],
  ["./l/${n}/a.js", ["l/m/a.js", "l/m/n/a.js"]],
  // Without a part between two slashes, esbuild looks in one folder only.
  ["./l/m${n}/a.js", []],
  ["./l/c+${n}.js", ["l/c+d.js"]],
  ["../up/${n}.js", ["../up/a.js"]],
  ["./l/../${n}n/a.js", ["l/m/n/a.js"]],
  ["./l/x${n}.js", []],
];

test("a template import matches the files that esbuild bundles", async (context) => {
  const root = path.join(await nativeRoot(context), "src");
  for (const file of files)
    await write(
      path.join(root, file),
      file.endsWith("json") ? "{}" : "export default 1;",
    );
  for (const [text, expected] of patterns) {
    const entry = path.join(root, "entry.ts");
    // The static imports load files that the pattern does not match.
    const loaded = files.map(
      (file) => `import ${JSON.stringify(`./${file}`)};`,
    );
    await write(
      entry,
      `${loaded.join("")}const n = "a"; import(\`${text}\`).catch(() => {});`,
    );
    const { metafile, outputFiles } = await build({
      absPaths: ["metafile"],
      bundle: true,
      entryPoints: [entry],
      logLevel: "silent",
      metafile: true,
      write: false,
    });
    const table = /__glob\(\{([^]*?)\}\);/.exec(outputFiles[0]!.text)![1]!;
    const keys = [...table.matchAll(/^\s*"(.*?)": \(\) =>/gm)].map(([, key]) =>
      path.join(root, key!),
    );
    const [matched] = (await matchedFiles(metafile, new BaseCopies())).values();
    assert.deepEqual(matched, keys, text);
    assert.deepEqual(
      new Set(matched),
      new Set(expected.map((file) => path.join(root, file))),
      text,
    );
  }
});

test("the module graph lists the files of a template import after the other imports", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "shared.mjs"), "export default 1;");
  await write(
    path.join(root, "l/a.mjs"),
    'import "./a.css"; export default 1;',
  );
  await write(path.join(root, "l/a.css"), "a { top: 0 }");
  await write(path.join(root, "l/own.mjs"), "export default 1;");
  await link(path.join(root, "shared.mjs"), path.join(root, "l/z.mjs"), "file");
  await write(
    path.join(root, "l/data.json"),
    JSON.stringify({ value: "text" }),
  );
  // The second pattern matches its own module.
  await write(
    path.join(root, "entry.mjs"),
    `const n = "a"; import(\`./l/\${n}.mjs\`);
import(\`./l/\${n}.json\`, { with: { type: "text" } });
import(\`./e\${n}.mjs\`); export { default } from "./l/own.mjs";`,
  );
  const { result } = await bundle(nativeParams(root), build);
  assert.deepEqual(
    result.modules.map(({ path, imports }) => [path, imports]),
    [
      [
        "entry.mjs",
        [
          "l/own.mjs",
          "l/a.mjs",
          "l/own.mjs",
          "shared.mjs",
          "l/data.json",
          "entry.mjs",
        ],
      ],
      ["l/a.css", []],
      ["l/a.mjs", ["l/a.css"]],
      ["l/data.json", []],
      ["l/own.mjs", []],
      ["shared.mjs", []],
    ],
  );
});

test("a template import of a folder link gives the files of its target", async (context) => {
  const root = await nativeRoot(context);
  await write(path.join(root, "target/a.mjs"), "export default 1;");
  await fs.mkdir(path.join(root, "src"));
  await link(path.join(root, "target"), path.join(root, "src/l"));
  await write(
    path.join(root, "src/entry.mjs"),
    'const n = "a"; export default import(`./l/${n}.mjs`);',
  );
  await write(
    path.join(root, "entry.mjs"),
    'export { default } from "./src/entry.mjs";',
  );
  const { result } = await bundle(nativeParams(root), build);
  assert.deepEqual(
    result.modules.find(({ path }) => path === "src/entry.mjs")?.imports,
    ["target/a.mjs"],
  );
});
