import assert from "node:assert/strict";
import test from "node:test";

import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const wrapper = `
import React, { createElement } from "react";
import { defineComponent, defineScreen } from "@mokly/mokly";
import { Card } from "./card.js";
export const badge = defineComponent({
  title: "Badge", path: "badge", description: "",
  propSchema: { type: "object", properties: { title: { type: "string" } }, additionalProperties: false },
  render: ({ title }) => <i>{title}</i>,
});
`;

const screen = `${wrapper}
const items = [{ id: "a", title: "One" }, { id: "b", title: "Two" }];
const one = { title: "One" };
const cases = {
  list: () => <ul>{items.map(({ id, ...item }) => <badge.Component {...item} key={id} />)}</ul>,
  line: () => <p><badge.Component {...one} key="first" /><badge.Component key="second" /></p>,
  named: () => <badge.Component {...one} key="key" moklyInstance="named" />,
  direct: () => createElement(badge.Component, { ...one, key: "direct" }),
  others: () => <><Card {...{}} key="card" /><p {...{ title: "html" }} key="html">Text</p></>,
};
export default defineScreen({ title: "Wrapper keys", description: "",
  render: ({ feature }) => cases[feature]() });
`;

const position = (source: string, tag: string) => {
  const lines = source.split("\n");
  const line = lines.findIndex((text) => text.includes(tag));
  return { line: line + 1, column: lines[line]!.indexOf(tag) + 1 };
};

const cases: [feature: string, uses: [string, string?][], html: string][] = [
  [
    "list",
    [
      ["badge-a", "<badge.Component {...item} key={id}"],
      ["badge-b", "<badge.Component {...item} key={id}"],
    ],
    "<ul><i>One</i><i>Two</i></ul>",
  ],
  [
    "line",
    [
      ["badge-first", '<badge.Component {...one} key="first"'],
      ["badge-second", '<badge.Component key="second"'],
    ],
    "<p><i>One</i><i></i></p>",
  ],
  ["named", [["named", '<badge.Component {...one} key="key"']], "<i>One</i>"],
  ["direct", [["badge"]], "<i>One</i>"],
  ["others", [], '<b>Default</b><p title="html">Text</p>'],
];

const screenFile = "app/screen.mockup.tsx";
const files = {
  "app/card.tsx": `export function Card({ title }) { return <b>{title}</b>; }
Card.defaultProps = { title: "Default" };`,
  ...storyMetas("./app/card.js", ["Card"]),
  "app/node_modules/fixture-jsx/package.json": JSON.stringify({
    name: "fixture-jsx",
    type: "module",
    exports: { "./jsx-dev-runtime": "./dev.js" },
  }),
  "app/node_modules/fixture-jsx/dev.js": `export { Fragment } from "react";
import { jsx } from "react/jsx-runtime";
export const jsxDEV = (type, props, key) => jsx(type, props, key);`,
};

for (const vite of [false, true]) {
  const compiler = vite ? "Vite" : "esbuild";

  for (const [name, pragma] of [
    ["", ""],
    [
      " through an installed JSX runtime",
      "/** @jsxImportSource fixture-jsx */",
    ],
  ] as const)
    test(`${compiler} without stories files gives a wrapper its key after a spread${name}`, async (context) => {
      const source = pragma + screen;
      const fixture = await storyUseFixture(
        context,
        { ...files, [screenFile]: source },
        screenFile,
      );
      const compiled = await fixture.compile(vite, false);
      for (const [feature, uses, html] of cases)
        await context.test(feature, async () => {
          const result = await compiled.screen({ feature });
          assert.deepEqual(
            result.instances.map(({ id, numbered, source }) => ({
              id,
              numbered,
              source,
            })),
            uses.map(([id, tag]) => ({
              id,
              numbered: undefined,
              source: tag && {
                path: screenFile,
                ...position(source, tag),
              },
            })),
          );
          assert.equal(withoutUsageMarkers(result.html), html);
        });
    });
}

test("an esbuild error after a key on the same line gives its authored column", async (context) => {
  const broken = '"./missing.js"';
  const source = `${wrapper}
export default defineScreen({ title: "Error", description: "",
  render: () => <><badge.Component {...{}} key="a" />{require(${broken})}</> });
`;
  const fixture = await storyUseFixture(
    context,
    { ...files, [screenFile]: source },
    screenFile,
  );
  const { line, column } = position(source, broken);
  for (const stories of [false, true])
    await assert.rejects(fixture.compile(false, stories), {
      message: `${screenFile}:${line}:${column}: Could not resolve ${broken}`,
    });
});
