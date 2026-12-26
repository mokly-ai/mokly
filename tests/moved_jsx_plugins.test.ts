import assert from "node:assert/strict";
import test from "node:test";

import {
  compile,
  edited,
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
    "a tag on two lines that a plugin adds in front",
    (code: string) =>
      edited(code, (text) =>
        text.appendLeft(code.indexOf("<Card"), '<Card\n label="added" />, '),
      ),
    { added: undefined, first: [2, 22] },
    inline.replace("<Card ", "<Card\n"),
  ],
  [
    "a changed attribute",
    (code: string) =>
      edited(code, (text) => text.replace('"first"', '"changed"')),
    { changed: [3, 3], last: [4, 3] },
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
    "a comment that names the position of each tag",
    (code: string) =>
      edited(code, (text) =>
        text.prepend(
          "/* jsxDEV { lineNumber: 3, columnNumber: 3 } { lineNumber: 4, columnNumber: 3 } */\n",
        ),
      ),
    authored,
  ],
  [
    "a tag that a plugin puts in the place of another tag",
    (code: string) =>
      edited(code, (text) => {
        const start = code.indexOf("<Card");
        text.remove(start, code.indexOf(",", start));
        text.appendLeft(start, '<Card label="added" />');
      }),
    { added: undefined, second: [4, 3], last: [5, 3] },
    column("<Card"),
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
      ...edited(code, () => undefined, { hires: true }),
      code: `/* Added */\n${code}`,
    }),
    inColumn,
    column("<Other"),
  ],
  [
    "an edit whose source map has one entry for two tags",
    (code: string) => edited(code, (text) => text.replace("uses", "all")),
    { first: [2, 22], last: [2, 46] },
    inline.replace("/>]", '/>, <Card label="last" />]'),
  ],
  [
    "a swap of two equal lines that keeps the text",
    (code: string) =>
      edited(
        code,
        (text) => {
          const line = "  <Card\n";
          const start = code.indexOf(line);
          const other = code.lastIndexOf(line);
          text.move(start, start + line.length, other + line.length);
          text.move(other, other + line.length, start + line.length);
        },
        { hires: true },
      ),
    { first: [5, 3], last: [3, 3] },
    source.replaceAll("<Card ", "<Card\n"),
  ],
  [
    "a swap of two equal lines whose source map has no entry for the other tags",
    (code: string) => ({
      code,
      map: {
        version: 3,
        sources: ["use.tsx"],
        names: [],
        mappings: ";;EAIE;;EAFA",
      },
    }),
    { ...unknown, added: undefined },
    source
      .replaceAll("<Card ", "<Card\n")
      .replace("];", `${added.repeat(3)}];`),
  ],
  [
    "an edit whose source map holds other code",
    (code: string) =>
      edited(`/* Added */\n${code}`, () => undefined, {
        hires: true,
        includeContent: true,
      }),
    inColumn,
    column("<Card"),
  ],
  ...[
    { sources: ["template.tsx"] },
    { sources: ["use.tsx"], sourceRoot: "/templates" },
  ].map(
    (names) =>
      [
        `a map of ${Object.values(names).join(" in ")}`,
        (code: string) => ({
          code: code.replace('"first"', '"first" added'),
          map: {
            version: 3,
            names: [],
            mappings: "AAAA;AACA;AACA;AACA;AACA",
            ...names,
          },
        }),
        { first: undefined, second: undefined, last: undefined },
        column("<Card"),
      ] as const,
  ),
] as const)
  test(`A later plugin gives only proven JSX positions after ${name}`, async () => {
    const { code } = await run([{ name: "edit", transform }, compile], text);
    assert.deepEqual(positions(code), expected);
  });

const moveAndCompile = async (code: string, id: string) =>
  compile.transform(`/* Added */\n${code}`, id);
for (const [name, transform, expected, text = source] of [
  [
    "without a source map",
    async (code: string, id: string) => (await moveAndCompile(code, id)).code,
    unknown,
  ],
  ["with a source map of the moved code", moveAndCompile, unknown],
  [
    "after a swap of two tags without a source map",
    async (code: string, id: string) => {
      const swapped = code.replace(/( .*first.*\n)( .*last.*\n)/u, "$2$1");
      return (await compile.transform(swapped, id)).code;
    },
    unknown,
  ],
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
  [
    "when it calls the factory through a variable",
    async (code: string, id: string) => {
      const result = await compile.transform(`/* Added */\n${code}`, id);
      const calls = result.code.replaceAll("_jsxDEV(", "create(");
      return { ...result, code: `${calls}\nvar create = _jsxDEV;` };
    },
    unknown,
  ],
  [
    "after it changes the type of one use",
    async (code: string, id: string) => {
      const result = await compile.transform(code, id);
      const changed = result.code.replace("(Card,", "(Other,");
      return { ...result, code: changed };
    },
    { first: undefined, second: [4, 3], last: [5, 3] },
    column("<Card"),
  ],
] as const)
  test(`A hook that moves and compiles JSX gives only proven positions ${name}`, async () => {
    const { code } = await run([{ name: "move-and-compile", transform }], text);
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
