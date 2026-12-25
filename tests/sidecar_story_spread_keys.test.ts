import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";

import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const components = `
import { createRef, forwardRef } from "react";
export const boxRef = createRef();
export function Card({ title, icon, children }) { return <b>{title}{icon}{children}</b>; }
Card.defaultProps = { title: "Default" };
export const Field = forwardRef(function FieldBody({ title }, ref) {
  return <i data-ref={ref === boxRef ? "box" : "other"}>{title}</i>;
});
`;

const screen = `
import React, { createElement } from "react";
import * as Namespace from "react";
import { defineComponent, defineScreen } from "@mokly/mokly";
import { boxRef, Card, Field } from "./parts.js";
const items = [{ key: "from-spread", id: "one", title: "One" }, { key: "from-spread", id: "two", title: "Two" }];
const plain = { title: "Plain" };
export const wrapper = defineComponent({
  title: "Wrapper", path: "wrapper", description: "",
  propSchema: { type: "object", additionalProperties: false },
  render: () => <i>Wrapped</i>,
});
const saved = <Card {...plain} key="saved" />;
const cases = {
  saved: () => saved,
  list: () => <ul>{items.map((item) => <Card {...item} key={item.id} />)}</ul>,
  order: () => <Card title="Before" {...plain} key="order" />,
  override: () => <Card {...plain} key="override" title="After" />,
  defaults: () => <Card {...{}} key="defaults" />,
  nullable: () => <Card {...plain} id="named" key={null} />,
  cleared: () => <Card key="first" {...plain} key={undefined} />,
  children: () => <Card {...plain} key="children"><p>First</p> and {"text"}</Card>,
  fragment: () => <><React.Fragment {...{}} key="f"><Card {...plain} key="a" /></React.Fragment><Card {...plain} key="b" /></>,
  nested: () => <Card {...plain} key="outer"><Card {...plain} key="inner" /><Card key="plain" title="Inner" /></Card>,
  attribute: () => <Card icon=<Card {...plain} key="icon" /> />,
  ref: () => <Field ref={boxRef} {...plain} key="ref" />,
  html: () => <p {...{ title: "html" }} key="html">Text</p>,
  wrapper: () => <wrapper.Component {...{}} key="wrapper" />,
  lines: () => <><Card {...plain} key="&#8232;" /><Card {...plain} key="same" />
    <Card key="next" /></>,
  direct: () => [
    createElement(Card, { ...plain, key: "named" }),
    React.createElement(Card, { ...plain, key: "default" }),
    Namespace.createElement(Card, { ...plain, key: "namespace" }),
  ],
};
export default defineScreen({ title: "Spread keys", description: "",
  render: ({ feature }) => cases[feature]() });
`;

const position = (source: string, tag: string) => {
  const lines = source.split("\n");
  const line = lines.findIndex((text) => text.includes(tag));
  return { line: line + 1, column: lines[line]!.indexOf(tag) + 1 };
};

type Uses = [id: string, tag: string][];

const cases: [feature: string, uses: Uses, html: string][] = [
  [
    "list",
    [
      ["Card-one", "<Card {...item} key={item.id}"],
      ["Card-two", "<Card {...item} key={item.id}"],
    ],
    "<ul><b>One</b><b>Two</b></ul>",
  ],
  ["saved", [["Card-saved", '<Card {...plain} key="saved"']], "<b>Plain</b>"],
  ["order", [["Card-order", '<Card title="Before"']], "<b>Plain</b>"],
  [
    "override",
    [["Card-override", '<Card {...plain} key="override"']],
    "<b>After</b>",
  ],
  [
    "defaults",
    [["Card-defaults", '<Card {...{}} key="defaults"']],
    "<b>Default</b>",
  ],
  ["nullable", [["Card-named", '<Card {...plain} id="named"']], "<b>Plain</b>"],
  ["cleared", [["Card", '<Card key="first"']], "<b>Plain</b>"],
  [
    "children",
    [["Card-children", '<Card {...plain} key="children"']],
    "<b>Plain<p>First</p> and text</b>",
  ],
  [
    "fragment",
    [
      ["Card-a", '<Card {...plain} key="a"'],
      ["Card-b", '<Card {...plain} key="b"'],
    ],
    "<b>Plain</b><b>Plain</b>",
  ],
  [
    "nested",
    [
      ["Card-outer", '<Card {...plain} key="outer"'],
      ["Card-inner", '<Card {...plain} key="inner"'],
      ["Card-plain", '<Card key="plain"'],
    ],
    "<b>Plain<b>Plain</b><b>Inner</b></b>",
  ],
  [
    "attribute",
    [
      ["Card", "<Card icon="],
      ["Card-icon", '<Card {...plain} key="icon"'],
    ],
    "<b><b>Plain</b></b>",
  ],
  ["ref", [["Field-ref", "<Field ref="]], '<i data-ref="box">Plain</i>'],
  [
    "lines",
    [
      ["Card-same", '<Card {...plain} key="same"'],
      ["Card-next", '<Card key="next"'],
    ],
    "<b>Plain</b><b>Plain</b><b></b>",
  ],
  ["html", [], '<p title="html">Text</p>'],
  ["direct", [], "<b>Plain</b><b>Plain</b><b>Plain</b>"],
];

const files = {
  "parts.tsx": components,
  ...storyMetas("./parts.js", ["Card", "Field"]),
};

for (const vite of [false, true]) {
  const compiler = vite ? "Vite" : "esbuild";
  const compile = async (context: TestContext, source: string) => {
    const fixture = await storyUseFixture(context, {
      ...files,
      "screen.mockup.tsx": source,
    });
    return fixture.compile(vite);
  };
  const instances = ({ instances }: RenderResult) =>
    instances.map(({ id, source }) => [id, source]);
  const located = (source: string, uses: Uses) =>
    uses.map(([id, tag]) => [
      id,
      { path: "screen.mockup.tsx", ...position(source, tag) },
    ]);

  test(`${compiler} records JSX with a key after a spread`, async (context) => {
    const recorded = await compile(context, screen);
    for (const [feature, uses, html] of cases)
      await context.test(feature, async () => {
        const result = await recorded.screen({ feature });
        assert.deepEqual(instances(result), located(screen, uses));
        assert.equal(
          withoutUsageMarkers(result.html).replaceAll("<!-- -->", ""),
          html,
        );
      });
    await context.test("wrapper", async () => {
      const result = await recorded.screen({ feature: "wrapper" });
      assert.deepEqual(
        instances(result),
        located(screen, [["wrapper-wrapper", "<wrapper.Component"]]),
      );
    });
  });

  test(`${compiler} records JSX with a key after a spread through Emotion`, async (context) => {
    const source = `/** @jsxImportSource @emotion/react */${screen}`;
    const recorded = await compile(context, source);
    const [feature, uses] = cases[0]!;
    assert.deepEqual(
      instances(await recorded.screen({ feature })),
      located(source, uses),
    );
  });

  test(`${compiler} records no JSX of a classic runtime module`, async (context) => {
    const recorded = await compile(
      context,
      `/** @jsxRuntime classic */${screen}`,
    );
    const result = await recorded.screen({ feature: "nested" });
    assert.deepEqual(result.instances, []);
  });
}
