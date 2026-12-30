import assert from "node:assert/strict";
import test from "node:test";

import { storyUseFixture } from "./helpers/story_use_render.js";

const cases = `
import { EventEmitterAsyncResource } from "node:events";
import { Suspense } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent, defineScreen, MockLink, mockLink, ReviewIgnore } from "@mokly/mokly";

const hidden = defineScreen({ path: "hidden", title: "Hidden", description: "", render: () => null });
export const Badge = defineComponent({
  path: "badge", title: "Badge", description: "",
  propSchema: { type: "object", additionalProperties: false,
    properties: { label: { type: "string" } }, required: ["label"] },
  props: { label: "Saved" }, render: ({ label }) => <b>{label}</b>,
});
const parts = {
  link: () => <MockLink to={Badge}>Badge</MockLink>,
  child: () => <MockLink to={Badge} asChild><button>Badge</button></MockLink>,
  helper: () => <a href={mockLink(Badge)}>Badge</a>,
  ignore: () => <ReviewIgnore id="date"><i>Today</i></ReviewIgnore>,
  component: () => <Badge.Component label="Ready" />,
  wrong: () => <MockLink to={hidden}>Hidden</MockLink>,
  unused: () => { attempt(() => mockLink(hidden)); return <i>Unused</i>; },
  props: () => <Badge.Component label={3} />,
};
export const attempt = (run) => { try { return run(); } catch (error) { return error.message; } };
/** A listener runs in the async context of its emitter. */
export function emitter() {
  const source = new EventEmitterAsyncResource({ name: "author" });
  source.on("part", (name, reply) => reply(attempt(() => renderToStaticMarkup(parts[name]()))));
  source.on("throw", () => { throw new Error("Author error"); });
  return source;
}
export function emit(source, name) {
  let html = "";
  source.emit("part", name, (value) => { html = value; });
  return html;
}
const early = emitter();
let old;
const Html = ({ make }) => <div dangerouslySetInnerHTML={{ __html: make() }} />;
function Arm() { old = emitter(); return null; }
export function part(source, name) {
  if (source === "direct") return <Html make={() => attempt(() => renderToStaticMarkup(parts[name]()))} />;
  if (source === "early") return <Html make={() => emit(early, name)} />;
  if (source === "arm") return <Arm />;
  if (source === "old") return <Html make={() => emit(old, name)} />;
  // An error of the author's own listener, then a valid link in the next one.
  return <Html make={() => attempt(() => early.emit("throw")) + emit(early, name)} />;
}
export const renderEarly = (name) => emit(early, name);`;

const parameters = `
  props: { source: "direct", name: "link" },
  propSchema: { type: "object", additionalProperties: false, required: ["source", "name"],
    properties: { source: { type: "string" }, name: { type: "string" } } },
  render: ({ source, name }) => part(source, name),`;

const files = {
  "cases.tsx": cases,
  "arm.mockup.tsx": `
    import { defineScreen } from "@mokly/mokly";
    import { part } from "./cases.js";
    export default defineScreen({ path: "arm", title: "Arm", description: "", ${parameters} });`,
  "screen.mockup.tsx": `
    import { defineComponent, definePage, defineScreen } from "@mokly/mokly";
    import { part, renderEarly } from "./cases.js";
    export { Badge } from "./cases.js";
    export default defineScreen({ path: "screen", title: "Screen", description: "", ${parameters} });
    export const Listening = defineComponent({ path: "listening", title: "Listening", description: "", ${parameters} });
    const page = (path, name) => definePage({ path, title: path, description: "", render: () =>
      "<!doctype html><html><head></head><body>" + renderEarly(name) + "</body></html>" });
    export const page_link = page("page/link", "link");
    export const page_wrong = page("page/wrong", "wrong");`,
  "Case.stories.tsx": `
    import { attempt, emitter, part, renderEarly } from "./cases.js";
    export default { title: "Stories" };
    export const Case = { args: { source: "direct", name: "link" }, render: ({ source, name }) => part(source, name) };
    const shown = (name) => ({ render: (_, { loaded }) => <p>{loaded[name]}</p> });
    export const Loader = { ...shown("text"), loaders: [() => ({ text: renderEarly("link") })] };
    /** The work of the first story goes on while the second story prepares. */
    let release, work;
    const own = () => { let text; emitter().emit("part", "wrong", (value) => { text = value; }); return text; };
    export const First = { ...shown("text"), loaders: [() => {
      work = new Promise((resolve) => { release = resolve; }).then(own);
      return { text: own() };
    }] };
    export const Second = { ...shown("text"), loaders: [async () => {
      const before = own();
      release();
      const first = await work;
      return { text: [before, first, own()].map((text) => /export (\\w+)/u.exec(text)?.[1]).join() };
    }] };`,
};

const missingSession = "Mokly markers require a sidecar render context";
const wrongLink = (location: string) => ({
  code: "unknown-link-definition",
  message: `${location}: referenced definition Hidden from cases.tsx is not exported by an entry module`,
});

for (const vite of [false, true])
  test(`the ${vite ? "Vite" : "esbuild"} path gives a listener the session of the running render`, async (context) => {
    const generation = await (
      await storyUseFixture(context, files, "screen.mockup.tsx")
    ).compile(vite);
    const story = (name: string, props = {}) =>
      generation.story(`Case.stories.tsx#${name}`, props);
    const arm = () =>
      generation.component("screen.mockup.tsx#Listening", {
        source: "arm",
        name: "link",
      });

    for (const name of ["link", "child", "helper", "ignore"])
      await context.test(name, async () => {
        const expected = await generation.screen({ source: "direct", name });
        assert.match(expected.html, /Badge|Today/u);
        await arm();
        for (const source of ["early", "old", "throw"]) {
          const props = { source, name };
          const { html } = await generation.screen(props);
          const authored = html.replace("Author error", "");
          assert.equal(authored, expected.html, source);
          assert.partialDeepStrictEqual(await story("Case", props), { html });
        }
      });

    await context.test("a registered component", async () => {
      await arm();
      for (const source of ["early", "old"]) {
        const result = await generation.screen({ source, name: "component" });
        assert.match(result.html, /<b>Ready<\/b>/u);
        assert.deepEqual(
          result.instances.map(({ componentPath }) => componentPath),
          ["badge"],
        );
      }
    });

    await context.test("an error names the render that runs", async () => {
      await arm();
      for (const source of ["early", "old"]) {
        const props = { source, name: "wrong" };
        await assert.rejects(
          generation.screen(props),
          wrongLink("screen.mockup.tsx export default"),
        );
        await assert.rejects(
          story("Case", props),
          wrongLink("Case.stories.tsx export Case"),
        );
        await assert.rejects(
          generation.component("screen.mockup.tsx#Listening", props),
          wrongLink("screen.mockup.tsx export Listening"),
        );
        await assert.rejects(
          generation.screen({ source, name: "unused" }),
          wrongLink("screen.mockup.tsx export default"),
        );
        await assert.rejects(generation.screen({ source, name: "props" }), {
          code: "component-props",
          message: /^screen\.mockup\.tsx export default: .*label/u,
        });
      }
    });

    await context.test("a page", async () => {
      const page = (name: string) =>
        generation.page(`screen.mockup.tsx#page_${name}`);
      assert.match((await page("link")).html, /<a href="mock:badge">Badge/u);
      await assert.rejects(page("wrong"), {
        code: "render-failed",
        message: /export page_wrong: referenced definition Hidden/u,
      });
    });

    await context.test("a loader runs in no render", async () => {
      await generation.screen({ source: "early", name: "link" });
      assert.partialDeepStrictEqual(await story("Loader"), {
        html: `<p>${missingSession}</p>`,
      });
    });

    await context.test("two preparations that overlap", async () => {
      await story("First");
      assert.partialDeepStrictEqual(await story("Second"), {
        html: "<p>Second,First,Second</p>",
      });
    });
  });
