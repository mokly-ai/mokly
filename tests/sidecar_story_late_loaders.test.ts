import assert from "node:assert/strict";
import test from "node:test";
import type { TestContext } from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderStoryResult } from "../packages/mokly/src/generated/sidecar/RenderStoryResult.js";

import { consumer } from "./helpers/mokly_serve.js";
import {
  bundleParams,
  installBindings,
  startSidecar,
} from "./helpers/sidecar.js";

const fresh = { code: "fresh-worker-required" };
const stories = "entry.stories.tsx";
const entry = "entry.mockup.tsx";
const view = { props: {}, viewport: "mobile", colorScheme: "light" };
const down = { storyId: `${stories}#Down`, name: "Down", reason: "down" };

/** Stories whose loader `fail` throws while another loader of the same level runs. */
async function setup(
  context: TestContext,
  source: string,
  preview = "",
  meta = "",
) {
  const root = await consumer(context, {
    ".storybook/preview.tsx": `${preview}; export const tags = [];`,
    [stories]: `
      const fail = async () => { throw new Error("down"); };
      const never = () => new Promise(() => {});
      export default { ${meta} render: (args, { loaded }) => <p>{JSON.stringify(loaded)}</p> };
      export const Good = {};
      ${source}`,
    [entry]: `
      import { defineComponent, definePage, defineScreen } from "@mokly/mokly";
      const text = { title: "Entry", description: "" };
      export const screen = defineScreen({ ...text, path: "screen", render: () => <p>screen</p> });
      export const component = defineComponent({
        ...text, path: "component", element: "test-entry",
        propSchema: { type: "object", additionalProperties: false, properties: {} }, props: {}, render: () => <p>component</p>,
      });
      export const page = definePage({
        ...text, path: "page", render: () => "<!doctype html><html><head></head><body></body></html>",
      });`,
  });
  const sidecar = startSidecar(context);
  await sidecar.call("hello");
  const { generation } = await sidecar.call<BundleResult>(
    "bundle",
    bundleParams({
      sourceRoot: root,
      entryFiles: [entry],
      parts: [{ storybook: ".storybook" }],
      storiesFiles: [stories],
    }),
  );
  await sidecar.call("cssModules", { generation, classMaps: {} });
  await installBindings(sidecar, generation);
  return {
    call: (method: string, params: object) =>
      sidecar.call(method, { generation, ...params }),
    story: (name: string, edits: object = {}) =>
      sidecar.call<RenderStoryResult>("renderStory", {
        generation,
        storyId: `${stories}#${name}`,
        ...view,
        ...edits,
      }),
    close: () => sidecar.call("shutdown"),
  };
}

const markup = (result: RenderStoryResult) =>
  "html" in result ? result.html : result.reason;

const loaded = (result: RenderStoryResult) =>
  markup(result)
    .replaceAll("&quot;", '"')
    .replace(/^<p>(.*)<\/p>$/, "$1");

test("no request renders or evaluates beside a loader of a failed story", async (context) => {
  const { call, story, close } = await setup(
    context,
    "export const Down = { loaders: [fail, never] };",
  );
  const entries = () => [
    ...["screen", "component"].map((name) =>
      call(name === "screen" ? "renderScreen" : "renderComponent", {
        handle: `${entry}#${name}`,
        entry: { path: name, title: "Entry" },
        ...view,
      }),
    ),
    call("renderPage", { handle: `${entry}#page` }),
    call("describe", {}),
    story("Good"),
    story("Good", { props: { label: "Edited" } }),
  ];
  for (const request of entries()) await request;
  assert.deepEqual(await story("Down"), down);
  for (const result of await Promise.allSettled(entries()))
    assert.equal(
      result.status === "rejected" && (result.reason as { code?: string }).code,
      fresh.code,
    );
  await close();
});

test("a loader that ended before the next request needs no fresh process", async (context) => {
  const { call, story, close } = await setup(
    context,
    `export const Down = { loaders: [fail, async () => { await null; }, async () => {
      await null; throw new Error("later");
    }] };`,
  );
  assert.deepEqual(await story("Down"), down);
  assert.equal(markup(await story("Good")), "<p>{}</p>");
  await call("renderPage", { handle: `${entry}#page` });
  await call("describe", {});
  await close();
});

test("a story does not run before a fresh process takes its request", async (context) => {
  const { story, close } = await setup(
    context,
    `let runs = 0;
     export const Down = { loaders: [fail, never] };
     export const Counted = { loaders: [() => ({ runs: ++runs })] };`,
  );
  assert.equal(loaded(await story("Counted")), '{"runs":1}');
  assert.equal(loaded(await story("Counted")), '{"runs":2}');
  assert.deepEqual(await story("Down"), down);
  await assert.rejects(story("Counted"), fresh);
  await assert.rejects(story("Down"), fresh);
  await close();
});

for (const [name, source, preview, meta] of [
  [
    "the preview",
    "export const Down = {};",
    `export const loaders = [async (context) => {
      if (context.name === "Down") throw new Error("down");
    }, (context) => context.name === "Down" ? new Promise(() => {}) : {}]`,
  ],
  [
    "the default export",
    "export const Down = {};",
    "",
    'loaders: [({ name }) => name === "Down" && fail(), ({ name }) => name === "Down" && never()],',
  ],
  ["a story object", "export const Down = { loaders: [fail, never] };"],
  [
    "a story function",
    "export const Down = () => <p />; Down.loaders = [fail, never];",
  ],
  [
    "the old story field",
    "export const Down = () => <p />; Down.story = { loaders: [fail, never] };",
  ],
  [
    "a level where a later loader throws at once",
    'export const Down = { loaders: [never, () => { throw new Error("down"); }] };',
  ],
] as const)
  test(`a fresh process follows a failed loader of ${name}`, async (context) => {
    const { story, close } = await setup(context, source, preview, meta);
    assert.deepEqual(await story("Down"), down);
    await assert.rejects(story("Good"), fresh);
    await close();
  });

test("loaders keep their order, their values, and one call of each", async (context) => {
  const { story, close } = await setup(
    context,
    `const calls = [];
     export const Loaded = { loaders: [
       () => { calls.push("first"); return { a: 1 }; },
       async () => { calls.push("second"); return { b: 2, a: 2 }; },
       () => ({ then(done) { calls.push("lazy"); done({ calls }); } }),
     ] };`,
  );
  const expected = { a: 2, b: 2, calls: ["first", "second", "lazy"] };
  assert.equal(loaded(await story("Loaded")), JSON.stringify(expected));
  await close();
});

test("only Storybook reads the result of a loader", async (context) => {
  const { story, close } = await setup(
    context,
    `let state = "before";
     let reads = 0;
     const own = Promise.resolve({});
     own.then = (...done) => { reads++; return Promise.prototype.then.apply(own, done); };
     export const Order = { loaders: [
       () => ({ then: (done) => done({ state }) }),
       () => { queueMicrotask(() => { state = "after"; }); },
     ] };
     export const Own = { loaders: [() => own, () => ({ get reads() { return reads; } })] };
     export const OwnDown = { loaders: [() => own, fail] };
     export const Lazy = { loaders: [() => ({ then() { reads++; } }), () => { throw new Error("down"); }] };`,
  );
  const order = loaded(await story("Order"));
  assert.equal(order, '{"state":"after"}');
  assert.equal(loaded(await story("Own")), '{"reads":1}');
  assert.equal(markup(await story("OwnDown")), "down");
  assert.equal(markup(await story("Lazy")), "down");
  assert.equal(loaded(await story("Own")), '{"reads":3}');
  await close();
});

test("Storybook reads the authored settings of a story with loaders", async (context) => {
  const { story, close } = await setup(
    context,
    `class Authored {
       #text = "class";
       loaders = [() => ({})];
       get render() { const text = this.#text; return () => <p>{text}</p>; }
     }
     export const Class = new Authored();
     export const Hidden = () => <p>hidden</p>;
     Hidden.story = Object.freeze(Object.defineProperty({ loaders: [() => ({})] }, "decorators", {
       value: [(Story) => <section><Story /></section>],
     }));`,
  );
  assert.equal(markup(await story("Class")), "<p>class</p>");
  assert.equal(
    markup(await story("Hidden")),
    "<section><p>hidden</p></section>",
  );
  await close();
});
