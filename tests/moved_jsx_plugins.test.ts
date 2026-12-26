import assert from "node:assert/strict";
import { SourceMap, type SourceMapPayload } from "node:module";
import test from "node:test";

import type { Plugin } from "vite";

import {
  compile,
  edited,
  hookOf,
  positions,
  printed,
  run,
} from "./helpers/moved_jsx.js";

const source = `import { Card } from "./card";
export const uses = [
  <Card label="first" />,
  <Card label="last" />,
];
`;
const authored = { first: [3, 3], last: [4, 3] };
const unknown = { first: undefined, last: undefined };

const added = '  <Card label="added" />,\n';
const inline = `import { Card } from "./card";
export const uses = [<Card label="first" />];
`;
const column = (last: string) => `import { Card, Other } from "./card";
export const uses = [
  <Card label="first" />,
  <Card label="second" />,
  ${last} label="last" />,
];
`;
const inColumn = { first: [3, 3], second: [4, 3], last: [5, 3] };
const multiline = `import { Card } from "./card";


export const uses = () => ({ a: 1, first: <Card
  label="first" />, last: <Card label="last" /> });
`;
const moved = { first: [4, 43], last: [5, 27] };
for (const [name, transform, expected, text = source] of [
  ["a new print", printed, moved, multiline],
  [
    "a new print without a source map",
    (code: string) => printed(code).code,
    unknown,
    multiline,
  ],
  [
    "a new print with a wrong source map",
    (code: string) => {
      const { code: result, map } = printed(code);
      return { code: result, map: { ...map, mappings: `;${map.mappings}` } };
    },
    unknown,
    multiline,
  ],
  [
    "an edit whose source map has no entry for the next tag",
    (code: string) => edited(code, (text) => text.replace("a: 1", "added: 1")),
    moved,
    multiline,
  ],
  [
    "an added first line without a source map",
    (code: string) => `/* Added */\n${code}`,
    authored,
  ],
  [
    "a tag that a plugin adds in front without a source map",
    (code: string) => code.replace("[<", '[<Card label="added" />, <'),
    { added: undefined, first: undefined },
    inline,
  ],
  [
    "a tag that a plugin adds in front with a source map",
    (code: string) =>
      edited(
        code,
        (text) =>
          text.appendLeft(code.indexOf("[<") + 1, '<Card label="added" />, '),
        { hires: true },
      ),
    { added: undefined, first: [2, 22] },
    inline,
  ],
  [
    "a changed line without a source map",
    (code: string) => code.replace("uses", "all"),
    authored,
  ],
  [
    "many added tags",
    (code: string) =>
      edited(code, (text) =>
        text.appendLeft(code.indexOf("  <Card"), added.repeat(5)),
      ),
    { added: undefined, ...authored },
  ],
  [
    "a comment that names the development call",
    (code: string) => edited(code, (text) => text.prepend("/* jsxDEV */\n")),
    authored,
  ],
  [
    "a comment that names a development call and its position",
    (code: string) =>
      edited(code, (text) =>
        text.prepend("/* jsxDEV({ lineNumber: 9, columnNumber: 9 }) */\n"),
      ),
    authored,
  ],
  [
    "an added first line that its source map omits",
    (code: string) => ({
      ...edited(code, () => undefined),
      code: `/* Added */\n${code}`,
    }),
    inColumn,
    column("<Other"),
  ],
  [
    "an edit whose source map holds other code",
    (code: string) =>
      edited(`/* Added */\n${code}`, () => undefined, { includeContent: true }),
    inColumn,
    column("<Card"),
  ],
  [
    "a map of another file",
    (code: string) => ({
      code: code.replace("first", "included"),
      map: {
        version: 3,
        sources: ["template.tsx"],
        names: [],
        mappings: "AAAA;AACA;AACA;AACA;AACA",
      },
    }),
    { included: undefined, last: undefined },
  ],
] as const)
  test(`A later plugin gives only proven JSX positions after ${name}`, async () => {
    const { code } = await run([{ name: "edit", transform }, compile], text);
    assert.deepEqual(positions(code), expected);
  });

const moveAndCompile = async (code: string, id: string) =>
  compile.transform(`/* Added */\n${code}`, id);
for (const [name, transform, expected] of [
  [
    "without a source map",
    async (code: string, id: string) => (await moveAndCompile(code, id)).code,
    unknown,
  ],
  ["with a source map of the moved code", moveAndCompile, unknown],
  [
    "with a source map of its input",
    async (code: string, id: string) => {
      const result = await compile.transform(code, id);
      const moved = result.code.replace(
        /lineNumber: (\d+)/gu,
        (_, line) => `lineNumber: ${Number(line) + 1}`,
      );
      return { ...result, code: moved };
    },
    authored,
  ],
] as const)
  test(`A hook that moves and compiles JSX gives only proven positions ${name}`, async () => {
    const { code } = await run(
      [{ name: "move-and-compile", transform }],
      source,
    );
    assert.deepEqual(positions(code), expected);
  });

test("Later plugins give the authored JSX positions through all their source maps", async () => {
  const { code } = await run(
    [
      {
        name: "edit",
        transform: (code: string) =>
          edited(code, (text) => text.replace("a: 1", "added: 1")),
      },
      { name: "print", transform: printed },
      compile,
    ],
    multiline,
  );
  assert.deepEqual(positions(code), moved);
});

test("The registration of moved JSX keeps the directives and the source map of a module", async () => {
  const text = `"use \\"quoted\\" text"; import { Card } from "./card";
export const use = <Card label="first" />;
`;
  const { code, map } = await run(
    [
      {
        name: "first-line",
        transform: (code: string) =>
          edited(code, (text) => text.prepend("/* Added */\n")),
      },
      compile,
    ],
    text,
  );
  assert.deepEqual(positions(code), { first: [2, 20] });
  assert.match(code, /^(?:\/\*.*\n)?"use \\"quoted\\" text";/u);
  const lines = code.split("\n");
  const line = lines.findIndex((text) => text.includes("{ Card }"));
  const entry = new SourceMap(map as SourceMapPayload).findEntry(
    line,
    lines[line]!.indexOf("Card }"),
  );
  assert.ok("originalLine" in entry);
  assert.deepEqual(
    [entry.originalLine, entry.originalColumn],
    [1, text.indexOf("Card }")],
  );
});

test("A hook that only reads the result of another hook does not end the search for JSX", async () => {
  const reader = {
    name: "reader",
    async transform(this: object, code: string, id: string) {
      await hookOf(compiler as Plugin).call(this, code, id);
      return `/* Added */\n${code}`;
    },
  };
  const compiler = { ...compile };
  const { code } = await run([reader, compiler], source);
  assert.deepEqual(positions(code), authored);
});

test("A wrapped transform hook keeps its result kind and its metadata", async () => {
  const filter = { id: /never/u };
  const transform = { order: "post", handler: (code: string) => `${code}\n` };
  Object.defineProperty(transform, "filter", { value: filter });
  const plugin = { name: "filtered", transform };
  const inner = {
    name: "inner",
    transform: Object.assign((code: string) => `/* Added */\n${code}`, {
      note: "kept",
    }),
  };
  // A read-only plugin is not wrapped, so its call is the first that Mokly sees.
  const outer = Object.freeze({
    name: "outer",
    transform(this: object, code: string, id: string) {
      const result: unknown = hookOf(inner).call(this, code, id);
      assert.equal(typeof result, "string");
      return result;
    },
  });
  const { code } = await run([plugin, outer, compile], source, [inner]);
  assert.equal(Reflect.get(plugin.transform, "filter"), filter);
  assert.equal(plugin.transform.order, "post");
  assert.equal(inner.transform.note, "kept");
  assert.deepEqual(positions(code), authored);
});
