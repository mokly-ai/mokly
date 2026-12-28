import assert from "node:assert/strict";
import { SourceMap, type SourceMapPayload } from "node:module";
import test from "node:test";

import { transform as esbuild } from "esbuild";
import { transformWithOxc } from "vite";

import {
  compile,
  edited,
  file,
  positions,
  printed,
  run,
  sourceTransform,
} from "./helpers/moved_jsx.js";

const component = `import { Card } from "./card";


export const Uses = () => ({ a: 1, first: <Card
  label="first" />, last: <Card label="last" /> });
`;
const moved = { first: [4, 43], last: [5, 27] };
const unknown = { first: undefined, last: undefined };
const print = { name: "print", transform: printed };
const unmappedPrint = (code: string) => printed(code).code;
for (const [name, before, after, expected] of [
  ["a new print", [print], [], moved],
  [
    "a new print without a source map",
    [{ name: "print", transform: unmappedPrint }],
    [],
    unknown,
  ],
  [
    "a new print of a read-only plugin",
    [Object.freeze({ name: "print", transform: printed })],
    [],
    unknown,
  ],
  [
    "two edits around the source transform",
    [
      {
        name: "edit",
        transform: (code: string) =>
          edited(code, (text) => text.replace("a: 1", "added: 1")),
      },
    ],
    [print],
    moved,
  ],
] as const)
  test(`A plugin before the source transform gives only proven JSX positions after ${name}`, async () => {
    const { code } = await run(
      [...before, sourceTransform, ...after, compile],
      component,
    );
    assert.deepEqual(positions(code), expected);
  });

const compileInline = async (code: string, name: string, options = {}) => {
  const result = await esbuild(code, {
    jsx: "automatic",
    jsxDev: true,
    loader: "tsx",
    minifyWhitespace: true,
    ...options,
    sourcefile: name,
    sourcemap: "external",
  });
  return { code: result.code, map: JSON.parse(result.map) as SourceMapPayload };
};
for (const [name, transform] of [
  ["without the query", (code: string) => compile.transform(code, file)],
  ["in each call", (code: string) => compileInline(code, file)],
  ["from another folder", (code: string) => compileInline(code, "app/use.tsx")],
  [
    "in an indirect call of the factory",
    async (code: string) => {
      const result = await compile.transform(code, file);
      return {
        ...result,
        code: result.code.replaceAll("_jsxDEV(", "(0, _jsxDEV)("),
      };
    },
  ],
  ["as another file", (code: string) => compileInline(code, "/app/other.tsx")],
] as const)
  test(`A call finds the JSX positions of its query variant when a compiler names the file ${name}`, async () => {
    for (const later of [[], [print]]) {
      const { code } = await run(
        [sourceTransform, ...later, { name: "compile", transform }],
        component,
        [],
        `${file}?variant`,
      );
      assert.deepEqual(positions(code), moved);
    }
  });

for (const [name, transform] of [
  [
    "names another file without a source map",
    async (code: string) => (await compileInline(code, "/app/other.tsx")).code,
  ],
  [
    "renames the factory and the components",
    (code: string) => compileInline(code, file, { minifyIdentifiers: true }),
  ],
] as const)
  test(`A query variant has no JSX positions when its compiler ${name}`, async () => {
    const { code } = await run(
      [sourceTransform, print, { name: "compile", transform }],
      component,
      [],
      `${file}?variant`,
    );
    assert.deepEqual(positions(code), unknown);
  });

test("The JSX positions of a query variant change no other value of the module", async () => {
  const other = `other.jsxDEV(0, 0, 0, 0, {
\tfileName: "/app/use.tsx",
\tlineNumber: 1,
\tcolumnNumber: 1
})`;
  const { code } = await run(
    [
      sourceTransform,
      {
        name: "compile",
        transform: (code: string) => compile.transform(code, file),
      },
    ],
    `export { factory };
import { jsxDEV as factory } from "react/jsx-dev-runtime";
export const call = (factory) => ${other.replace("other.jsxDEV", "factory")};
${component}export const value = ${other};\n`,
    [],
    `${file}?variant`,
  );
  assert.deepEqual(positions(code), { first: [11, 43], last: [12, 27] });
  assert.ok(code.includes('_jsxFileName = "/app/use.tsx"'), code);
  assert.ok(code.includes(other), code);
  assert.ok(code.includes(other.replace("other.jsxDEV", "factory")), code);
});

test("The JSX positions of a module need no other JSX runtime than its own", async () => {
  const transform = (code: string, id: string) =>
    transformWithOxc(code, id, {
      jsx: { runtime: "automatic", development: true, importSource: "./view" },
    });
  const { code } = await run(
    [print, { name: "vite:oxc", transform }],
    `export const use = <h1 label="first" />;\n`,
  );
  assert.deepEqual(positions(code), { first: [1, 20] });
  assert.deepEqual(
    new Set(Array.from(code.matchAll(/ from "(.*?)"/gu), ([, name]) => name)),
    new Set(["./view/jsx-dev-runtime"]),
  );
});

test("The full names of the calls of a query variant keep the source map of a one-line module", async () => {
  let input = "";
  const transform = async (code: string) => {
    input = code;
    const { code: compiled, map } = await compileInline(code, file);
    const { version, ...fields } = map;
    // The map class of a compiler can hold a field in a getter.
    const inherited = Object.create({ version }) as object;
    return { code: compiled, map: Object.assign(inherited, fields) };
  };
  const { code, map } = await run(
    [sourceTransform, { name: "compile", transform }],
    component,
    [],
    `${file}?variant`,
  );
  assert.ok(Object.hasOwn(map as SourceMapPayload, "version"));
  const line = code.split("\n").findIndex((text) => text.includes('"last"'));
  const start = code.split("\n")[line]!;
  const authored = (text: string) => {
    const lines = input.split("\n");
    const at = lines.findIndex((line) => line.includes(text));
    return [at, lines[at]!.indexOf(text)];
  };
  for (const [compiled, text] of [
    ["import{Card}", "import { Card }"],
    ['"last"', '"last"'],
  ] as const) {
    const column = start.indexOf(compiled);
    const entry = new SourceMap(map as SourceMapPayload).findEntry(
      line,
      column,
    );
    assert.ok("originalLine" in entry);
    assert.deepEqual(
      [entry.generatedColumn, entry.originalLine, entry.originalColumn],
      [column, ...authored(text)],
    );
  }
});
