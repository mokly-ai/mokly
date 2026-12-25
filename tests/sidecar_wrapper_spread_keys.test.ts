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
  propSchema: { type: "object", properties: { title: { type: "string" }, "data-var": { type: "boolean" } }, additionalProperties: false },
  render: ({ title }) => <i>{title}</i>,
});
`;

const screen = `${wrapper}
const items = [{ id: "a", title: "One" }, { id: "b", title: "Two" }];
const one = { title: "One" };
const cases = {
  list: () => <ul>{items.map(({ id, ...item }) => <badge.Component {...item} key={id} />)}</ul>,
  line: () => <p><badge.Component {...one} key="first" /><badge.Component key="second" /></p>,
  later: () => <badge.Component {...one} key="replaced" {...{ key: "later" }} />,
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
  [
    "later",
    [["badge-later", '<badge.Component {...one} key="replaced"']],
    "<i>One</i>",
  ],
  ["named", [["named", '<badge.Component {...one} key="key"']], "<i>One</i>"],
  ["direct", [["badge"]], "<i>One</i>"],
  ["others", [], '<b>Default</b><p title="html">Text</p>'],
];

const screenFile = "app/screen.mockup.tsx";
const files = {
  "app/card.tsx": `export function Card({ title, ...rest }) { return <b {...rest}>{title}</b>; }
Card.defaultProps = { title: "Default" };`,
  ...storyMetas("./app/card.js", ["Card"]),
};

for (const vite of [false, true]) {
  const compiler = vite ? "Vite" : "esbuild";

  for (const [name, pragma, tested] of [
    ["", "", cases],
    [
      " through Emotion",
      "/** @jsxImportSource @emotion/react */",
      cases.filter(([feature]) => ["list", "others"].includes(feature)),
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
      for (const [feature, uses, html] of tested)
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

for (const specifier of ["./child.js", "./child.tsx?preview"])
  test(`Vite gives a wrapper its key in a circular import of ${specifier}`, async (context) => {
    const tag = "<badge.Component {...{}} key={id}";
    const child = `import React from "react";
import { badge } from "./badge.mockup.js";
import { early } from "./cycle.js";
export function Child({ id }) { return ${tag} {...{ title: id }} />; }
export const first = () => early;
`;
    const fixture = await storyUseFixture(
      context,
      {
        ...files,
        "app/badge.mockup.tsx": wrapper,
        "app/child.tsx": child,
        "app/cycle.ts": `import { Child } from "./child.js";
export const early = Child({ id: "early" });`,
        [screenFile]: `import React from "react";
import { defineScreen } from "@mokly/mokly";
import { Child, first } from "${specifier}";
export default defineScreen({ title: "Circular", description: "",
  render: () => <>{first()}<Child id="late" /></> });
`,
      },
      screenFile,
    );
    const { instances } = await (await fixture.compile(true, false)).screen();
    const source = { path: "app/child.tsx", ...position(child, tag) };
    assert.deepEqual(
      instances.map(({ id, source }) => ({ id, source })),
      [
        { id: "badge-early", source },
        { id: "badge-late", source },
      ],
    );
  });

test("a key after a spread and a bare attribute names a wrapper", async (context) => {
  const source = `${wrapper}
export default defineScreen({ title: "Bare", description: "",
  render: () => <badge.Component {...{}} data-var key="bare" /> });
`;
  const fixture = await storyUseFixture(
    context,
    { ...files, [screenFile]: source },
    screenFile,
  );
  const { instances } = await (await fixture.compile(false, false)).screen();
  assert.deepEqual(
    instances.map(({ id }) => id),
    ["badge-bare"],
  );
});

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
