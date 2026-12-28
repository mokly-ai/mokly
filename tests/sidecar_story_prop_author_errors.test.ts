import assert from "node:assert/strict";
import test from "node:test";

import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";

import { cases, parts, props } from "./helpers/story_author_props.js";
import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

const screen = `
import { defineScreen } from "@mokly/mokly";
import { cases } from "./cases.js";
export { Badge } from "./cases.js";
export default defineScreen({
  path: "screen", title: "Screen", description: "",
  props: { scenario: "own" },
  propSchema: { type: "object", additionalProperties: false,
    properties: { scenario: { type: "string" } }, required: ["scenario"] },
  render: ({ scenario }) => cases[scenario](),
});`;

const page = `
import { renderToStaticMarkup } from "react-dom/server";
import { definePage } from "@mokly/mokly";
import { cases } from "./cases.js";
const page = (path, name) => definePage({ path, title: path, description: "",
  render: () => "<!doctype html><html><head></head><body>"
    + renderToStaticMarkup(cases[name]()) + "</body></html>" });
export const author = page("author", "html");
export const link = page("link", "link");`;

const stories = `
import { cases } from "./cases.js";
export default { title: "Stories" };
export const Case = { args: { scenario: "own" }, render: ({ scenario }) => cases[scenario]() };`;

const outer = [
  "own",
  "ownEarly",
  "ownClass",
  "ownClassEarly",
  "ownOnce",
  "ownRef",
  "ownMade",
  "ownMadeKeyed",
  "ownProxy",
  "story",
  "storyOnce",
  "storyRef",
  "onceInner",
  "onceInnerMade",
  "html",
  "plain",
  "proxy",
  "array",
  "object",
  "classContent",
  "later",
  "inner",
  "swapped",
].map((scenario) => [scenario, "<i>Outer</i>"] as const);
const fallbacks = [...outer, ["nested", "<div><i>Outer</i></div>"]] as const;

const unknownLink = {
  code: "unknown-link-definition",
  message: /referenced definition Hidden/u,
};
const invalidProps = { code: "component-props", message: /label/u };
const failures = [
  ["link", unknownLink],
  ["linkInGetter", unknownLink],
  ["nestedLink", unknownLink],
  ["props", invalidProps],
  ["propsInner", invalidProps],
  [
    "instance",
    {
      code: "render-failed",
      message: /moklyInstance must be lowercase kebab-case/u,
    },
  ],
] as const;

/** The recorded props that hold a counted value, by the id of the use. */
function recordedReads({ instances }: RenderResult) {
  return instances.map(({ id, props }) => [
    id,
    JSON.stringify(props).match(/read-\d+/gu) ?? [],
  ]);
}

for (const vite of [false, true])
  test(`the ${vite ? "Vite" : "esbuild"} path keeps an error of a getter in the props of a story component with its author`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "parts.tsx": parts,
      "props.ts": props,
      "cases.tsx": cases,
      "screen.mockup.tsx": screen,
      "page.mockup.tsx": page,
      "Case.stories.tsx": stories,
      ...storyMetas("./parts.js", [
        "Card",
        "Panel",
        "Field",
        "Item",
        "Made",
        "Swap",
        "Guarded",
      ]),
      "Menu.stories.tsx": `
        import { Menu } from "./parts.js";
        export default { title: "Menu", component: Menu };
        export const Primary = { render: () => <Menu entry={{}} /> };`,
    });
    const generation = await fixture.compile(vite);
    const story = (scenario: string) =>
      generation.story("Case.stories.tsx#Case", { scenario });

    for (const [scenario, expected] of fallbacks)
      await context.test(scenario, async () => {
        const { html } = await generation.screen({ scenario });
        assert.equal(withoutUsageMarkers(html), expected);
        assert.partialDeepStrictEqual(await story(scenario), { html });
      });

    await context.test("a page", async () => {
      const { html } = await generation.page("page.mockup.tsx#author");
      assert.match(html, /<body><i>Outer<\/i><\/body>/u);
      await assert.rejects(generation.page("page.mockup.tsx#link"), {
        code: "render-failed",
        message: unknownLink.message,
      });
    });

    await context.test("an error that nothing catches", async () => {
      await assert.rejects(generation.screen({ scenario: "uncaught" }), {
        code: "render-failed",
        message:
          "screen.mockup.tsx export default (mobile, light): Author error of title",
      });
      assert.deepEqual(await story("uncaught"), {
        storyId: "Case.stories.tsx#Case",
        name: "Case",
        reason: "Author error of title",
      });
    });

    await context.test("a record holds the value that renders", async () => {
      const item = await generation.screen({ scenario: "countItem" });
      assert.equal(
        withoutUsageMarkers(item.html),
        "<section><b>read-1</b></section>",
      );
      assert.deepEqual(recordedReads(item), [
        ["Card", ["read-1"]],
        ["Item", ["read-1"]],
      ]);
      const html = await generation.screen({ scenario: "countHtml" });
      assert.equal(
        withoutUsageMarkers(html.html),
        '<section><i title="read-1"></i><span title="read-1"></span></section>',
      );
      assert.deepEqual(recordedReads(html), [["Card", ["read-1", "read-1"]]]);
      const deep = await generation.screen({ scenario: "countDeep" });
      assert.equal(
        withoutUsageMarkers(deep.html),
        '<nav><i title="read-1"></i><u>read-1</u></nav>',
      );
      assert.deepEqual(recordedReads(deep), [["Menu", ["read-1", "read-1"]]]);
      const { html: reads } = await generation.screen({
        scenario: "countReads",
      });
      assert.match(reads, /<i>1,1,1<\/i>$/u);
    });

    await context.test("a getter that suspends", async () => {
      const { html, instances } = await generation.screen({
        scenario: "suspended",
      });
      assert.equal(
        withoutUsageMarkers(html),
        "<section><b>Ready</b><u>Ready</u></section>",
      );
      assert.deepEqual(
        instances.map(({ id }) => id),
        ["Card", "Item"],
      );
    });

    await context.test("a use with a ref", async () => {
      const { html, instances } = await generation.screen({ scenario: "refs" });
      assert.equal(
        withoutUsageMarkers(html),
        "<section><b>Field</b></section>",
      );
      assert.deepEqual(
        instances.map(({ id }) => id),
        ["Card", "Field"],
      );
    });

    await context.test("two uses that share one element", async () => {
      const { html, instances, slots } = await generation.screen({
        scenario: "countShared",
      });
      const section = '<section><span title="Shared"></span></section>';
      assert.equal(withoutUsageMarkers(html), section + section);
      assert.deepEqual(
        instances.map(({ id }) => id),
        ["Card", "Panel"],
      );
      assert.deepEqual(
        slots.map(({ name, instanceKey, regionIds }) => [
          name,
          instanceKey,
          regionIds.length,
        ]),
        instances.map(({ key }) => ["children-one", key, 1]),
      );
    });

    for (const [scenario, expected] of failures)
      await context.test(scenario, async () => {
        await assert.rejects(generation.screen({ scenario }), expected);
        await assert.rejects(story(scenario), expected);
      });
  });
