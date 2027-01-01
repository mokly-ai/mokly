import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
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
      import { ran } from "./ran";
      const fail = async () => { throw new Error("down"); };
      const never = () => new Promise(() => {});
      export default { ${meta} render: (args, { loaded }) => ran(<p>{JSON.stringify(loaded)}</p>) };
      export const Good = {};
      ${source}`,
    [entry]: `
      import { ran } from "./ran";
      import { defineComponent, definePage, defineScreen } from "@mokly/mokly";
      const text = { title: "Entry", description: "" };
      export const screen = defineScreen({ ...text, path: "screen", render: () => ran(<p>screen</p>) });
      export const component = defineComponent({
        ...text, path: "component", element: "test-entry",
        propSchema: { type: "object", additionalProperties: false, properties: {} }, props: {}, render: () => ran(<p>component</p>),
      });
      export const page = definePage({
        ...text, path: "page", render: () => ran("<!doctype html><html><head></head><body></body></html>"),
      });`,
  });
  const log = path.join(root, "ran.txt");
  const sidecar = startSidecar(context);
  const bundle = async (version: number) => {
    await fs.writeFile(
      path.join(root, "ran.ts"),
      `import fs from "node:fs";
       export function ran(value) { fs.appendFileSync(${JSON.stringify(log)}, "ran ${version},"); return value; }
       ran();`,
    );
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
    return generation;
  };
  await sidecar.call("hello");
  const generation = await bundle(1);
  await installBindings(sidecar, generation);
  return {
    bundle,
    ran: () => fs.readFile(log, "utf8"),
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
  const { bundle, call, ran, story, close } = await setup(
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
  const before = await ran();
  assert.equal(before.split(",").length, 7, before);
  assert.deepEqual(await story("Down"), down);
  const edited = await bundle(2);
  const requests = [...entries(), call("describe", { generation: edited })];
  for (const result of await Promise.allSettled(requests))
    assert.equal(
      result.status === "rejected" && (result.reason as { code?: string }).code,
      fresh.code,
    );
  assert.equal(await ran(), before);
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
    "the old story field with a hidden setting",
    `export const Down = () => <p />;
     Down.story = Object.defineProperty({ loaders: [fail, never] }, "decorators", { value: [] });`,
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

test("a loader can replace the next one, and a list can have its own iterator", async (context) => {
  const { story, close } = await setup(
    context,
    `export const Next = {};
     const own = [() => ({ own: "index" })];
     own[Symbol.iterator] = () => [() => ({ own: "iterator" })].values();
     export const Own = { loaders: own };`,
    "",
    `loaders: globalThis.list = [
      () => { globalThis.list[1] = () => ({ next: "new" }); },
      () => ({ next: "old" }),
    ],`,
  );
  assert.equal(loaded(await story("Next")), '{"next":"new"}');
  assert.equal(loaded(await story("Own")), '{"next":"new","own":"iterator"}');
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
     export const Throws = { loaders: [
       () => Object.defineProperty(Promise.resolve(), "constructor", { get() { throw new Error("read"); } }),
       () => { throw new Error("down"); },
     ] };
     export const Lazy = { loaders: [() => ({ then() { reads++; } }), () => { throw new Error("down"); }] };`,
  );
  const order = loaded(await story("Order"));
  assert.equal(order, '{"state":"after"}');
  assert.equal(loaded(await story("Own")), '{"reads":1}');
  assert.equal(markup(await story("OwnDown")), "down");
  assert.equal(markup(await story("Throws")), "down");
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
     const names = new WeakMap();
     const Named = (Story, { moduleExport, originalStoryFn }) =>
       <b title={names.get(moduleExport)}>{String(originalStoryFn === moduleExport)}<Story /></b>;
     const same = [({ moduleExport }) => ({ known: names.get(moduleExport) })];
     export const Keyed = { loaders: same, decorators: [Named] };
     names.set(Keyed, "object");
     export const Called = (args, { loaded }) => <p>{loaded.known}</p>;
     Object.assign(Called, { loaders: same, decorators: [Named] });
     names.set(Called, "function");
     export const Hidden = () => <p>hidden</p>;
     Hidden.story = Object.freeze(Object.defineProperty({ loaders: [() => ({})] }, "decorators", {
       value: [(Story) => <section><Story /></section>],
     }));`,
  );
  assert.equal(markup(await story("Class")), "<p>class</p>");
  assert.equal(
    loaded(await story("Keyed")),
    '<b title="object">false<p>{"known":"object"}</p></b>',
  );
  assert.equal(
    markup(await story("Called")),
    '<b title="function">true<p>function</p></b>',
  );
  assert.equal(
    markup(await story("Hidden")),
    "<section><p>hidden</p></section>",
  );
  await close();
});
