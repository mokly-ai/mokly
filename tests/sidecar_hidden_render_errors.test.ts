import assert from "node:assert/strict";
import test from "node:test";

import { storyUseFixture } from "./helpers/story_use_render.js";

const cases = `
import { Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent, defineScreen, MockLink, mockLink, ReviewIgnore } from "@mokly/mokly";

const fallback = <i>Fallback</i>;
const hidden = defineScreen({ path: "hidden", title: "Hidden", description: "", render: () => null });
export const Badge = defineComponent({
  path: "badge", title: "Badge", description: "",
  propSchema: { type: "object", additionalProperties: false,
    properties: { label: { type: "string" } }, required: ["label"] },
  props: { label: "Saved" }, render: ({ label }) => <b>{label}</b>,
});
const invalid = <Badge.Component label={3} />;

function Boom() { throw new Error("Product error"); }
function Caught() {
  try { return <a href={mockLink(hidden)}>Hidden</a>; } catch { return <i>Caught</i>; }
}
/** React calls a component again without its props when it names the component in a trace. */
function Linked({ to, children } = {}) {
  return <a href={mockLink(to)}>{children}</a>;
}
export function catchLink() {
  try { mockLink(hidden); } catch { /* The caller goes on. */ }
}
function Nested() {
  const html = renderToStaticMarkup(<Suspense fallback={fallback}>{invalid}</Suspense>);
  return <div dangerouslySetInnerHTML={{ __html: html }} />;
}
/** React renders the content again when the thrown promise settles in the same render. */
function again(content) {
  let ready = false;
  function Content() {
    if (!ready) throw { then(resolve) { ready = true; resolve(); } };
    return content;
  }
  return <Suspense fallback={fallback}><Content /></Suspense>;
}
export const cases = {
  props: () => <Suspense fallback={fallback}>{invalid}</Suspense>,
  link: () => <Suspense fallback={fallback}><MockLink to={hidden}>Hidden</MockLink></Suspense>,
  ignore: () => <Suspense fallback={fallback}><ReviewIgnore id="Bad id" /></Suspense>,
  caught: () => <Caught />,
  caughtFirst: () => <><Caught /><Suspense fallback={fallback}>{invalid}</Suspense></>,
  nested: () => <Nested />,
  invalidAgain: () => again(invalid),
  healthyAgain: () => again(<Badge.Component label="Ready" />),
  author: () => <Suspense fallback={fallback}><Boom /></Suspense>,
  authorInIgnore: () =>
    <Suspense fallback={fallback}><ReviewIgnore id="valid"><Boom /></ReviewIgnore></Suspense>,
  authorInLinked: () =>
    <Suspense fallback={fallback}><Linked to="screen"><Boom /></Linked></Suspense>,
  authorAfterProps: () => <><Suspense fallback={fallback}>{invalid}</Suspense><Boom /></>,
  failing: () => <Boom />,
};`;

const screen = `
import { defineScreen } from "@mokly/mokly";
import { cases } from "./cases.js";
export { Badge } from "./cases.js";
export default defineScreen({
  path: "screen", title: "Screen", description: "",
  props: { scenario: "author" },
  propSchema: { type: "object", additionalProperties: false,
    properties: { scenario: { type: "string" } }, required: ["scenario"] },
  render: ({ scenario }) => cases[scenario](),
});`;

const pages = `
import { renderToStaticMarkup } from "react-dom/server";
import { definePage } from "@mokly/mokly";
import { cases, catchLink } from "./cases.js";
const page = (title, render) => definePage({ path: "page/" + title.toLowerCase(), title, description: "", render });
const html = (body) => "<!doctype html><html><head></head><body>" + body + "</body></html>";
const react = (title) => page(title, () => html(renderToStaticMarkup(cases[title]())));
export const props = react("props");
export const link = react("link");
export const caught = react("caught");
export const author = react("author");
export const text = page("Text", () => { catchLink(); return html("Text"); });
export const promise = page("Promise", async () => { catchLink(); throw new Error("Product error"); });
export const ownCatch = page("Own", () => {
  try { cases.failing().type(); } catch { return html("<i>Own fallback</i>"); }
});`;

const stories = `
import { cases } from "./cases.js";
export default { title: "Stories" };
export const Case = { args: { scenario: "author" }, render: ({ scenario }) => cases[scenario]() };`;

const renderer = `
import { cases, catchLink } from "./cases.js";
export default ({ entry, node, props }) => {
  if (props.label === "Caught") catchLink();
  return props.label === "Hidden" ? <>{node}{cases.props()}</> : node;
};`;

const invalidProps = { code: "component-props", message: /label/u };
const unknownLink = {
  code: "unknown-link-definition",
  message: /referenced definition Hidden/u,
};
const failures = [
  ["props", invalidProps],
  ["link", unknownLink],
  ["ignore", { code: "render-failed", message: /ReviewIgnore\.id must be/u }],
  ["caught", unknownLink],
  ["caughtFirst", unknownLink],
  ["nested", invalidProps],
  ["invalidAgain", invalidProps],
  ["authorAfterProps", invalidProps],
] as const;

test("an error of Mokly's own code that React or the author's code catches fails the render", async (context) => {
  const fixture = await storyUseFixture(context, {
    "cases.tsx": cases,
    "screen.mockup.tsx": screen,
    "page.mockup.tsx": pages,
    "Case.stories.tsx": stories,
    "renderer.tsx": renderer,
  });
  const generation = await fixture.compile(false, true, "renderer.tsx");
  const story = (scenario: string) =>
    generation.story("Case.stories.tsx#Case", { scenario });

  // React keeps the trace of a component, so only its first author error calls it again.
  await context.test("an author's error keeps its fallback", async () => {
    for (const scenario of ["authorInIgnore", "authorInLinked", "author"]) {
      const { html } = await generation.screen({ scenario });
      assert.equal(html, "<i>Fallback</i>", scenario);
      assert.partialDeepStrictEqual(await story(scenario), {
        html: "<i>Fallback</i>",
      });
    }
  });

  for (const [scenario, expected] of failures)
    await context.test(scenario, async () => {
      await assert.rejects(generation.screen({ scenario }), expected);
      await assert.rejects(story(scenario), expected);
    });

  await context.test("a component page", async () => {
    const page = (label: string) =>
      generation.component("screen.mockup.tsx#Badge", { label });
    await assert.rejects(page("Hidden"), invalidProps);
    await assert.rejects(page("Caught"), unknownLink);
    assert.match((await page("Saved")).html, /<b>Saved<\/b>/u);
  });

  await context.test("a page of the author's own document", async () => {
    const page = (name: string) => generation.page(`page.mockup.tsx#${name}`);
    for (const name of ["link", "caught", "text", "promise"])
      await assert.rejects(page(name), {
        code: "render-failed",
        message: unknownLink.message,
      });
    await assert.rejects(page("props"), {
      code: "render-failed",
      message: invalidProps.message,
    });
    assert.match((await page("author")).html, /<body><i>Fallback<\/i>/u);
    assert.match((await page("ownCatch")).html, /<i>Own fallback<\/i>/u);
  });

  await context.test("content that React renders again stays", async () => {
    const { html, instances } = await generation.screen({
      scenario: "healthyAgain",
    });
    assert.match(html, /<b>Ready<\/b>/u);
    assert.deepEqual(
      instances.map(({ id }) => id),
      ["badge"],
    );
  });

  await context.test("a story that fails itself is a failed view", async () => {
    assert.deepEqual(await story("failing"), {
      storyId: "Case.stories.tsx#Case",
      name: "Case",
      reason: "Product error",
    });
  });
});
