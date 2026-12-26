import assert from "node:assert/strict";
import { SourceMap, type SourceMapPayload } from "node:module";
import test from "node:test";

import { transform as esbuild } from "esbuild";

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

const compileInline = async (code: string, name: string) => {
  const result = await esbuild(code, {
    jsx: "automatic",
    jsxDev: true,
    loader: "tsx",
    minifyWhitespace: true,
    sourcefile: name,
    sourcemap: "external",
  });
  return { code: result.code, map: JSON.parse(result.map) as unknown };
};
for (const [name, transform] of [
  ["without the query", (code: string) => compile.transform(code, file)],
  ["in each call", (code: string) => compileInline(code, file)],
  ["from another folder", (code: string) => compileInline(code, "app/use.tsx")],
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

test("The full names of the calls of a query variant keep the source map of a one-line module", async () => {
  let input = "";
  const transform = (code: string) => {
    input = code;
    return compileInline(code, file);
  };
  const { code, map } = await run(
    [sourceTransform, { name: "compile", transform }],
    component,
    [],
    `${file}?variant`,
  );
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
