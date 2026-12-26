import assert from "node:assert/strict";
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
    const { code } = await run(
      [sourceTransform, print, { name: "compile", transform }],
      component,
      [],
      `${file}?variant`,
    );
    assert.deepEqual(positions(code), moved);
  });
