import assert from "node:assert/strict";
import test from "node:test";

import {
  AuthoringRuntime,
  definitions,
} from "../packages/mokly/src/authoring/runtime.js";
import type { Generation } from "../packages/mokly/src/sidecar/bundle.js";
import { renderSession } from "../packages/mokly/src/sidecar/render-session.js";

import { storyUseFixture } from "./helpers/story_use_render.js";

const source = `
import { EventEmitter } from "node:events";
import { renderToStaticMarkup } from "react-dom/server";
import { defineComponent, defineScreen, MockLink, mockLink, ReviewIgnore } from "@mokly/mokly";

export const Badge = defineComponent({
  path: "badge", title: "Badge", description: "",
  propSchema: { type: "object", additionalProperties: false,
    properties: { label: { type: "string" } }, required: ["label"] },
  props: { label: "Saved" }, render: ({ label }) => <b>{label}</b>,
});
const text = "first";
const early = mockLink(Badge);
let outside;
try { renderToStaticMarkup(<MockLink to={Badge}>{text}</MockLink>); }
catch (error) { outside = error.message; }
const parts = {
  text: () => <b>{text}</b>,
  link: () => <MockLink to={Badge}>{text}</MockLink>,
  ignore: () => <ReviewIgnore id="date">{text}</ReviewIgnore>,
  component: () => <Badge.Component label={text} />,
  helper: () => <a href={mockLink(Badge)}>{text}</a>,
  constant: () => <a href={early}>{text}</a>,
  hidden: () => { mockLink(Badge); return <b>{text}</b>; },
  unknown: () => <a href="mock:nowhere">{text}</a>,
  outside: () => <i>{outside}</i>,
};
const listeners = (globalThis.authorListeners ??= new EventEmitter());
listeners.on("part", (name, reply) => reply(renderToStaticMarkup(parts[name]())));
const ask = (name) => {
  const replies = [];
  listeners.emit("part", name, (html) => replies.push(html));
  return replies.join("|");
};
export default defineScreen({ path: "screen", title: "Screen", description: "",
  props: { name: "text" },
  propSchema: { type: "object", additionalProperties: false, required: ["name"],
    properties: { name: { type: "string" } } },
  render: ({ name }) => <div dangerouslySetInnerHTML={{ __html: ask(name) }} /> });`;

const missingSession = "Mokly markers require a sidecar render context";
const hint =
  "; the code can belong to an earlier compile, so remove its event listener when the module runs again";
const earlierLink = /href="mock:mokly-earlier-compile-[0-9a-f]{48}"/u;

for (const vite of [false, true])
  test(`the ${vite ? "Vite" : "esbuild"} path names the listener of an earlier compile as a possible cause`, async (context) => {
    const first = await (
      await storyUseFixture(context, {
        "screen.mockup.tsx": source,
      })
    ).compile(vite);
    for (const name of ["link", "helper", "constant"])
      assert.match(
        (await first.screen({ name })).html,
        /<a href="mock:badge">first/u,
      );

    const second = await first.edited({
      "screen.mockup.tsx": source.replace('"first"', '"second"'),
    });
    for (const name of ["link", "ignore", "component"])
      await assert.rejects(second.screen({ name }), {
        message: `screen.mockup.tsx export default (mobile, light): ${missingSession}${hint}`,
      });
    for (const name of ["helper", "constant"]) {
      const { html } = await second.screen({ name });
      assert.match(html, earlierLink, name);
      assert.match(html, /<a href="mock:badge">second/u, name);
    }

    await context.test("a render that works stays as it is", async () => {
      for (const name of ["text", "hidden"])
        assert.match(
          (await second.screen({ name })).html,
          /<b>first<\/b>\|<b>second<\/b>/u,
        );
    });

    await context.test("another cause gets no hint", async () => {
      const { html } = await second.screen({ name: "unknown" });
      assert.match(html, /href="mock:nowhere"/u);
      assert.doesNotMatch(html, /earlier-compile/u);
      const outside = await second.screen({ name: "outside" });
      assert.match(
        outside.html,
        new RegExp(`<i>${missingSession}</i>\\|<i>${missingSession}</i>`, "u"),
      );
    });
  });

const compile = {};
const runtime = new AuthoringRuntime(undefined, compile);
const folder = new AuthoringRuntime(undefined, compile);
const target = {};
definitions.set(target, { kind: "screen", input: {}, runtime });
const session = renderSession(
  {
    params: { sourceRoot: "/project" },
    dependencyRoots: [],
    runtime,
    graphs: new Map([["folder", { runtime: folder }]]),
  } as unknown as Generation,
  { viewport: "desktop", colorScheme: "light" },
);

for (const [name, other] of [
  ["another folder graph of the compile", folder],
  ["code outside each compile", new AuthoringRuntime()],
] as const)
  test(`a helper of ${name} gets no hint`, () => {
    for (const link of [
      other.definitionLink(target),
      runtime.render(session, () => other.definitionLink(target)),
    ]) {
      assert.match(link, /^mock:mokly-reference-[0-9a-f]{48}$/u);
      assert.equal(session.logicalLink(link), link);
      assert.equal(session.logicalLink(`${link}#part`), `${link}#part`);
    }
    assert.throws(() => runtime.render(session, () => other.session()), {
      message: missingSession,
    });
  });

test("a link that another process made gets no hint", () => {
  const link = `mock:mokly-reference-${"0".repeat(48)}`;
  assert.equal(session.logicalLink(link), link);
});
