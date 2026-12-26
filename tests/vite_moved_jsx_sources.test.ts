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
import { constant } from "./constant.js?variant";
import { constant as other } from "./constant.js?other";
import { make as makeBoth } from "./both.js";
import { make } from "./factory.js";
const Uses = () => <>{Object.values(make("rows")())}{makeBoth()}{constant}{other}</>;
export default defineScreen({ title: "Moved", description: "", render: () => <Uses /> });`,
  ...storyMetas("./Card.js", ["Card"]),
};

const authored = [
  ["factory", "factory.tsx", 6, 31],
  ["last", "factory.tsx", 6, 60],
  ["both", "both.tsx", 7, 18],
  ["memo", "both.tsx", 7, 44],
  ["constant", "constant.tsx", 4, 25],
  ["constant", "constant.tsx", 4, 25],
];

const babel = (options: string, order = "null") => `{
  name: "print-again", enforce: "pre",
  transform: { order: ${order}, handler(code, id) {
    if (!/\\/(?:factory|both|constant)\\.tsx(?:\\?variant)?$/.test(id)) return;
    const result = transformSync(code, {
      filename: id, babelrc: false, configFile: false, sourceMaps: true,
      parserOpts: { plugins: ["typescript", "jsx"] }, plugins: [${options}],
    });
    return { code: result.code, map: result.map };
  } },
}`;
const reactCompiler = babel(
  `[ReactCompiler, { compilationMode: "annotation" }]`,
);
const config = (plugins: string) => `
import { transformSync } from "@babel/core";
import ReactCompiler from "babel-plugin-react-compiler";
import { transformWithOxc } from "vite";
export default { plugins: [${plugins}] };`;

for (const [name, plugins] of [
  ["a plugin that changes no code", `{ name: "none" }`],
  ["@babel/core", babel("")],
  ["React Compiler", reactCompiler],
  ["an early hook of @babel/core", babel("", `"pre"`)],
  [
    "a compiler that names the file without its query",
    `${babel("")}, {
      name: "compile", enforce: "pre",
      transform: (code, id) => /\\.tsx\\?/.test(id)
        ? transformWithOxc(code, id.split("?")[0], {
            jsx: { runtime: "automatic", development: true },
          })
        : undefined,
    }`,
  ],
] as const)
  test(`Vite gives a story use only its authored position after ${name}`, async (context) => {
    const fixture = await storyUseFixture(context, {
      ...files,
      "vite.config.ts": config(plugins),
    });
    const { instances } = await (await fixture.compile(true)).screen();
    assert.deepEqual(
      instances.map(({ props, source }) => [
        props.label?.[1],
        source?.path,
        source?.line,
        source?.column,
      ]),
      authored,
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
        ["Card-5", ' at "usage/constant.tsx":4:25'],
      ],
    );
  });
