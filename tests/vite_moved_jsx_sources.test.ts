import assert from "node:assert/strict";
import test from "node:test";

import { viteFixture } from "./fixtures/vite/support.js";
import { write } from "./helpers/static_changes.js";
import { command } from "./helpers/static_publication.js";
import { storyMetas, storyUseFixture } from "./helpers/story_use_render.js";

const files = {
  "Card.tsx": `export const Card = ({ label }) => <b>{label}</b>;`,
  "factory.tsx": `import { Card } from "./Card.js";

export function make(rows) {
  "use memo";

  return () => ({ a: rows, b: <Card label="factory" />, c: <Card label="last" /> });
}
`,
  "both.tsx": `import { Card } from "./Card.js";

export function Top() { return <i>Top</i>; }

export function make() {
  "use memo";
  return [(() => <Card label="both" />)(), <Card key="memo" label="memo" />];
}
`,
  // The source transform changes nothing in a module without a component.
  "constant.tsx": `import { Card } from "./Card.js";


export const constant = <Card label="constant" />;
`,
  "screen.mockup.tsx": `import { defineScreen } from "@mokly/mokly";
import { constant } from "./constant.js";
import { make as makeBoth } from "./both.js";
import { make } from "./factory.js";
const Uses = () => <>{Object.values(make("rows")())}{makeBoth()}{constant}</>;
export default defineScreen({ title: "Moved", description: "", render: () => <Uses /> });`,
  ...storyMetas("./Card.js", ["Card"]),
};

const authored = {
  factory: ["factory.tsx", 6, 31],
  last: ["factory.tsx", 6, 60],
  both: ["both.tsx", 7, 18],
  memo: ["both.tsx", 7, 44],
  constant: ["constant.tsx", 4, 25],
};

const babel = (options: string, map = "result.map") => `{
  name: "print-again", enforce: "pre",
  transform(code, id) {
    if (!/\\/(?:factory|both|constant)\\.tsx$/.test(id)) return;
    const result = transformSync(code, {
      filename: id, babelrc: false, configFile: false, sourceMaps: true,
      parserOpts: { plugins: ["typescript", "jsx"] }, plugins: [${options}],
    });
    return { code: result.code, map: ${map} };
  },
}`;
const reactCompiler = babel(
  `[ReactCompiler, { compilationMode: "annotation" }]`,
);
/** Its map has no entry for a tag after its edit. */
const replacement = `{
  name: "replace", enforce: "pre",
  transform(code, id) {
    if (!id.endsWith("/factory.tsx")) return;
    const text = new MagicString(code);
    text.replace("a: rows, b: ", "added: rows, b: ");
    return { code: text.toString(), map: text.generateMap() };
  },
}`;
const firstLine = `{
  name: "first-line", enforce: "pre",
  transform: (code, id) => id.endsWith(".tsx") ? "/* Added */\\n" + code : undefined,
}`;
const config = (plugins: string) => `
import { transformSync } from "@babel/core";
import ReactCompiler from "babel-plugin-react-compiler";
import MagicString from "magic-string";
export default { plugins: [${plugins}] };`;

const unknown = {
  factory: undefined,
  last: undefined,
  both: undefined,
  memo: undefined,
  constant: undefined,
};
for (const [name, plugins, expected] of [
  ["@babel/core", babel(""), authored],
  ["React Compiler", reactCompiler, authored],
  ["two plugins", `${replacement}, ${babel("")}`, authored],
  ["@babel/core without a source map", babel("", "null"), unknown],
  [
    "@babel/core with a wrong source map",
    babel("", '{ ...result.map, mappings: ";" + result.map.mappings }'),
    unknown,
  ],
  ["an added first line without a source map", firstLine, authored],
] as const)
  test(`Vite gives a story use only its authored position after ${name}`, async (context) => {
    const fixture = await storyUseFixture(context, {
      ...files,
      "vite.config.ts": config(plugins),
    });
    const { instances } = await (await fixture.compile(true)).screen();
    assert.deepEqual(
      Object.fromEntries(
        instances.map(({ props, source }) => [
          props.label?.[1],
          source && [source.path, source.line, source.column],
        ]),
      ),
      expected,
    );
  });

for (const [name, plugins] of [
  ["@babel/core", babel("")],
  ["React Compiler", reactCompiler],
] as const)
  test(`Vite warnings name the authored position of a numbered use after ${name}`, async (context) => {
    const { root } = await viteFixture(context);
    await write(
      root,
      "mokly.config.json",
      JSON.stringify({ compiler: "vite", roots: [{ dir: "usage" }] }),
    );
    await write(root, "vite.config.ts", config(plugins));
    for (const [file, source] of Object.entries(files))
      await write(root, `usage/${file}`, source);
    const { code, stderr } = await command(
      root,
      "build",
      ["--no-changes", "--out=.context/site"],
      "plain",
    ).result;
    assert.equal(code, 0, stderr);
    assert.deepEqual(
      [...stderr.matchAll(/instance "([\w-]+)"(.*) has a numbered id/gu)].map(
        ([, id, place]) => [id, place],
      ),
      [
        ["Card-2", ' at "usage/factory.tsx":6:60'],
        ["Card-3", ' at "usage/both.tsx":7:18'],
        ["Card-4", ' at "usage/constant.tsx":4:25'],
      ],
    );
  });
