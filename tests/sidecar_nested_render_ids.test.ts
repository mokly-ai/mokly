import assert from "node:assert/strict";
import test from "node:test";

import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import {
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const cases = `
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent } from "@mokly/mokly";

const schema = (properties) => ({ type: "object", additionalProperties: false, properties, required: Object.keys(properties) });
export const Badge = defineComponent({
  path: "ui/badge", title: "Badge", description: "", props: { label: "Saved" },
  propSchema: schema({ label: { type: "string" } }), render: ({ label }) => <b>{label}</b>,
});
export const Card = defineComponent({
  path: "ui/card", title: "Card", description: "", props: {}, slots: ["children"], propSchema: schema({}),
  render: ({ children }) => <section>{children}<Nested><Badge.Component label="Card" /></Nested></section>,
});
export const html = (label) => renderToStaticMarkup(<Badge.Component label={label} />);
export const Html = ({ markup }) => <div dangerouslySetInnerHTML={{ __html: markup }} />;
function Nested({ children }) { return <Html markup={renderToStaticMarkup(children)} />; }
const parts = {
  one: () => <Nested><Badge.Component label="One" /></Nested>,
  two: () => <><Nested><Badge.Component label="One" /></Nested><Nested><Badge.Component label="Two" /></Nested></>,
  deep: () => <Nested><Badge.Component label="Outer" /><Nested><Badge.Component label="Inner" /></Nested></Nested>,
  named: () => <Nested><Badge.Component moklyInstance="named" label="Named" /></Nested>,
  card: () => <Nested><Card.Component><Badge.Component label="Slot" /></Card.Component></Nested>,
  slots: () => <Card.Component><Badge.Component label="Slot" /></Card.Component>,
  text: () => { html("Text"); return <Badge.Component label="Outside" />; },
  outside: () => <Badge.Component label="Outside" />,
  before: () => <><Nested><Badge.Component label="One" /></Nested><Badge.Component label="Outside" /></>,
  after: () => <><Badge.Component label="Outside" /><Nested><Badge.Component label="One" /></Nested></>,
};
export const part = (name) => parts[name]();`;

const parameters = `
  props: { name: "one" },
  propSchema: { type: "object", additionalProperties: false, required: ["name"],
    properties: { name: { type: "string" } } },
  render: ({ name }) => part(name),`;

const files = {
  "cases.tsx": cases,
  "screen.mockup.tsx": `
    import { defineComponent, definePage, defineScreen } from "@mokly/mokly";
    import { html, part } from "./cases.js";
    export { Badge, Card } from "./cases.js";
    export default defineScreen({ path: "screen", title: "Screen", description: "", ${parameters} });
    export const Panel = defineComponent({ path: "panel", title: "Panel", description: "", ${parameters} });
    export const page = definePage({ path: "page", title: "Page", description: "", render: () =>
      "<!doctype html><html><head></head><body>" + html("Page") + "</body></html>" });`,
  "Case.stories.tsx": `
    import { html, Html, part } from "./cases.js";
    export default { title: "Stories" };
    export const Case = { args: { name: "one" }, render: ({ name }) => part(name) };
    export const Loader = {
      loaders: [async () => { await null; return { markup: html("Loader") }; }],
      render: (_, { loaded }) => <><Html markup={loaded.markup} />{part("one")}</>,
    };
    let markup;
    export const Hook = {
      beforeEach: () => { markup = html("Hook"); return () => { html("Cleanup"); }; },
      render: () => <><Html markup={markup} />{part("one")}</>,
    };`,
};

const badge =
  "76a86068dafee89a6493191e79957a865a1550bdd73309cfaf33c3168f1fd79e";
/** The id of each use, with a mark when it gives the `instance-numbered` warning. */
const ids = ({ instances }: RenderResult) =>
  instances.map(({ id, numbered }) => (numbered ? `${id}!` : id));

for (const vite of [false, true]) {
  const compiler = vite ? "Vite" : "esbuild";

  test(`${compiler}: a view keeps the ids of its nested renders at each render`, async (context) => {
    const generation = await (
      await storyUseFixture(context, files)
    ).compile(vite);
    const story = (name: string, props = {}) =>
      generation.story(
        `Case.stories.tsx#${name}`,
        props,
      ) as Promise<RenderResult>;
    const expected = {
      one: ["badge"],
      two: ["badge", "badge-2!"],
      deep: ["badge", "badge-2!"],
      named: ["named"],
      card: ["card", "badge", "badge"],
      slots: ["card", "badge", "badge"],
      text: ["badge-2"],
      before: ["badge", "badge-2!"],
      after: ["badge", "badge-2!"],
    };
    const views = Object.entries(expected).flatMap(([name, value]) => [
      { value, render: () => generation.screen({ name }) },
      {
        value,
        render: () => generation.component("screen.mockup.tsx#Panel", { name }),
      },
      { value, render: () => story("Case", { name }) },
    ]);
    for (const name of ["Loader", "Hook"])
      views.push({ value: ["badge", "badge-2!"], render: () => story(name) });
    const page = () => generation.page("screen.mockup.tsx#page");

    const first = new Map<unknown, RenderResult>();
    const firstPage = await page();
    assert.ok(firstPage.html.includes(`instance="${badge}"`));
    for (const view of views) {
      const result = await view.render();
      assert.deepEqual(ids(result), view.value);
      first.set(view, result);
    }
    for (const view of [...views.toReversed(), ...views])
      assert.deepEqual(await view.render(), first.get(view));
    assert.deepEqual(await page(), firstPage);
  });

  test(`${compiler}: an edit of a use in a nested render stays at the next render`, async (context) => {
    const generation = await (
      await storyUseFixture(context, files)
    ).compile(vite);
    await generation.screen({ name: "one" });
    const edits = {
      [badge]: {
        componentPath: "ui/badge",
        set: { label: "Edited" },
        unset: [],
      },
    };
    const edited = await generation.screen({ name: "one" }, edits);
    assert.match(edited.html, /<b>Edited<\/b>/u);
    assert.deepEqual(await generation.screen({ name: "one" }, edits), edited);
  });

  test(`${compiler}: an edit reaches the nested use or the other use of one id`, async (context) => {
    const generation = await (
      await storyUseFixture(context, files)
    ).compile(vite);
    for (const name of ["before", "after"]) {
      const saved = await generation.screen({ name });
      for (const { key, id, props } of saved.instances) {
        const [, label] = props.label as [string, string];
        const edited = await generation.screen(
          { name },
          {
            [key]: {
              componentPath: "ui/badge",
              set: { label: "Edited" },
              unset: [],
            },
          },
        );
        assert.deepEqual(ids(edited), ids(saved));
        assert.equal(
          withoutUsageMarkers(edited.html),
          withoutUsageMarkers(saved.html).replace(label, "Edited"),
          `${name} ${id}`,
        );
      }
    }
  });

  test(`${compiler}: a compile after a source edit gives the same ids`, async (context) => {
    const generation = await (
      await storyUseFixture(context, files)
    ).compile(vite);
    const saved = await generation.screen({ name: "two" });
    const next = await generation.edited({
      "cases.tsx": cases.replace("<b>{label}</b>", "<i>{label}</i>"),
    });
    const changed = {
      ...saved,
      html: saved.html.replace(/<(\/?)b>/gu, "<$1i>"),
    };
    assert.notEqual(changed.html, saved.html);
    for (let render = 0; render < 2; render += 1) {
      assert.deepEqual(await next.screen({ name: "two" }), changed);
      assert.deepEqual(await generation.screen({ name: "two" }), saved);
    }
  });

  test(`${compiler}: each story starts from the nested renders of its beforeAll hook`, async (context) => {
    const generation = await (
      await storyUseFixture(context, {
        ...files,
        "Setup.stories.tsx": `
          import { Html, part } from "./cases.js";
          export default { title: "Setup" };
          export const Nested = { render: () => part("two") };
          export const Shown = { render: () => <><Html markup={globalThis.setupMarkup} />{part("one")}</> };
          export const Slots = { render: () => part("slots") };
          export const Outside = { render: () => part("outside") };
          export const Both = { render: () => <><Html markup={globalThis.setupMarkup} />{part("outside")}</> };`,
        ".storybook/main.ts": `
          export default { framework: '@storybook/react-vite', stories: ['../*.stories.tsx'] };`,
        ".storybook/preview.ts": `
          import { html } from "../cases.js";
          export function beforeAll() { globalThis.setupMarkup = html("Setup"); }`,
      })
    ).compile(vite);
    const expected = {
      Nested: ["badge-2!", "badge-3!"],
      Shown: ["badge", "badge-2!"],
      Slots: ["card", "badge", "badge-2!"],
      Outside: ["badge-2"],
      Both: ["badge", "badge-2!"],
    };
    const names = Object.keys(expected) as (keyof typeof expected)[];
    const render = (from: Pick<typeof generation, "story">, name: string) =>
      from.story(`Setup.stories.tsx#${name}`) as Promise<RenderResult>;
    const first = new Map<string, RenderResult>();
    for (const name of names) {
      const result = await render(generation, name);
      assert.deepEqual(ids(result), expected[name]);
      first.set(name, result);
    }
    for (const name of names)
      assert.deepEqual(await render(generation, name), first.get(name));

    const next = await generation.edited({
      "cases.tsx": `${cases}\n// Edited`,
    });
    for (const name of names.toReversed())
      assert.deepEqual(await render(next, name), first.get(name));
  });
}
