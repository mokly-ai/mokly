import assert from "node:assert/strict";
import test from "node:test";

import { storyUseFixture } from "./helpers/story_use_render.js";

/**
 * Each case gives a helper of Mokly props of which one throws when a read of
 * it runs the author's getter.
 */
const cases = `
import { Suspense } from "react";
import { jsx } from "react/jsx-runtime";
import { defineComponent, MockLink, ReviewIgnore, ReviewIgnoreScope } from "@mokly/mokly";

export const Badge = defineComponent({
  path: "badge", title: "Badge", description: "",
  propSchema: { type: "object", additionalProperties: false,
    properties: { label: { type: "string" } }, required: ["label"] },
  slots: ["icon"],
  props: { label: "Saved" }, render: ({ label, icon }) => <b>{icon}{label}</b>,
});
const fallback = <i>Fallback</i>;
function broken(props, ...names) {
  for (const name of names)
    Object.defineProperty(props, name, {
      enumerable: true,
      get() { throw new Error("Author error of " + name); },
    });
  return props;
}
/** React reads the children of an element, so the author's code calls the helper itself. */
const use = (helper, props) => {
  const Use = () => helper(props);
  return () => <Suspense fallback={fallback}><Use /></Suspense>;
};
const label = { label: "Ready" };
export const cases = {
  element: () => <Suspense fallback={fallback}>
    {jsx(MockLink, broken({ children: "Link" }, "to"))}</Suspense>,
  link: use(MockLink, broken({ children: "Link" }, "to")),
  linkTitle: use(MockLink, broken({ to: "screen", children: "Link" }, "title")),
  ignoreId: use(ReviewIgnore, broken({}, "id")),
  ignoreKey: use(ReviewIgnore, broken({ id: "valid" }, "materialKey")),
  ignoreChildren: use(ReviewIgnore, broken({ id: "valid" }, "children")),
  ignoreOff: () => <ReviewIgnoreScope enabled={false}>
    {use(ReviewIgnore, broken({ id: "valid" }, "children"))()}</ReviewIgnoreScope>,
  scope: use(ReviewIgnoreScope, broken({}, "enabled")),
  scopeChildren: use(ReviewIgnoreScope, broken({ enabled: true }, "children")),
  component: use(Badge.Component, broken({}, "label")),
  componentSlot: use(Badge.Component, broken({ ...label }, "icon")),
  componentName: use(Badge.Component, broken({ ...label }, "moklyInstance")),
  badId: use(ReviewIgnore, broken({ id: "Bad id" }, "materialKey", "children")),
  badKey: use(ReviewIgnore, broken({ id: "valid", materialKey: "bad" }, "children")),
  badScope: use(ReviewIgnoreScope, broken({ enabled: "yes" }, "children")),
  uncaught: () => jsx(MockLink, broken({ children: "Link" }, "to")),
};`;

const screen = `
import { defineScreen } from "@mokly/mokly";
import { cases } from "./cases.js";
export { Badge } from "./cases.js";
export default defineScreen({
  path: "screen", title: "Screen", description: "",
  props: { scenario: "link" },
  propSchema: { type: "object", additionalProperties: false,
    properties: { scenario: { type: "string" } }, required: ["scenario"] },
  render: ({ scenario }) => cases[scenario](),
});`;

const page = `
import { renderToStaticMarkup } from "react-dom/server";
import { definePage } from "@mokly/mokly";
import { cases } from "./cases.js";
const names = ["link", "ignoreId", "scope", "component"];
export default definePage({
  path: "page", title: "Page", description: "",
  render: () => "<!doctype html><html><head></head><body>"
    + names.map((name) => renderToStaticMarkup(cases[name]())).join("") + "</body></html>",
});`;

const stories = `
import { cases } from "./cases.js";
export default { title: "Stories" };
export const Case = { args: { scenario: "link" }, render: ({ scenario }) => cases[scenario]() };`;

const authorErrors = [
  "element",
  "link",
  "linkTitle",
  "ignoreId",
  "ignoreKey",
  "ignoreChildren",
  "ignoreOff",
  "scope",
  "scopeChildren",
  "component",
  "componentSlot",
  "componentName",
];
const checks = [
  ["badId", "ReviewIgnore.id must be lowercase kebab-case"],
  ["badKey", "ReviewIgnore.materialKey must be a SHA-256 digest"],
  ["badScope", "ReviewIgnoreScope.enabled must be boolean"],
] as const;

test("an error of an author's getter in the props of a Mokly helper is the author's error", async (context) => {
  const fixture = await storyUseFixture(context, {
    "cases.tsx": cases,
    "screen.mockup.tsx": screen,
    "page.mockup.tsx": page,
    "Case.stories.tsx": stories,
  });
  const generation = await fixture.compile(false);
  const story = (scenario: string) =>
    generation.story("Case.stories.tsx#Case", { scenario });

  for (const scenario of authorErrors)
    await context.test(scenario, async () => {
      const { html } = await generation.screen({ scenario });
      assert.match(html, /<i>Fallback<\/i>/u);
      assert.partialDeepStrictEqual(await story(scenario), { html });
    });

  await context.test("a page keeps each fallback", async () => {
    const { html } = await generation.page("page.mockup.tsx#default");
    assert.match(html, /<body>(?:<i>Fallback<\/i>){4}<\/body>/u);
  });

  await context.test(
    "a check comes before the read of a later prop",
    async () => {
      for (const [scenario, message] of checks) {
        const expected = {
          code: "render-failed",
          message: new RegExp(message),
        };
        await assert.rejects(
          generation.screen({ scenario }),
          expected,
          scenario,
        );
        await assert.rejects(story(scenario), expected, scenario);
      }
    },
  );

  await context.test(
    "an error that nothing catches keeps its text",
    async () => {
      await assert.rejects(generation.screen({ scenario: "uncaught" }), {
        code: "render-failed",
        message:
          "screen.mockup.tsx export default (mobile, light): Author error of to",
      });
      assert.deepEqual(await story("uncaught"), {
        storyId: "Case.stories.tsx#Case",
        name: "Case",
        reason: "Author error of to",
      });
    },
  );
});
