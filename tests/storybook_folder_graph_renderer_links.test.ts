import assert from "node:assert/strict";
import test from "node:test";

import { currentDocumentPath } from "@mokly/model";

import { readCatalogueIndex } from "../packages/viewer/src/catalogue/index_reader.js";

import {
  aliasedRendererStyleFiles,
  legacyRoute,
  moduleRoute,
  rendererClass,
  rendererStyleFiles,
  stylesheetLinks,
  ui,
  uiInk,
  uiRoute,
  uiScreen,
  web,
  webScreen,
} from "./fixtures/storybook_renderer_styles.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import { completed, consumer, serve } from "./helpers/mokly_serve.js";
import { build, write } from "./helpers/static_changes.js";
import { timings } from "./helpers/static_timings.js";

const buildArgs = ["--no-changes", "--strict", "--sidecars=1"];
const view = (entry: string) => `${entry}/index.mobile.html`;
const uiAlpha = `${ui}/specs/alpha.mockup.tsx`;
const plainScreen = {
  [`${ui}/specs/plain.screen.html`]: "---\ntitle: Plain\n---\n<p>Plain</p>",
};

function component(element: string) {
  return `import React from 'react';
    import { defineComponent } from '@mokly/mokly';
    export default defineComponent({ title: '${element}', description: '', relatedDocs: [],
      element: '${element}', propSchema: { type: 'object', properties: { label: { type: 'string' } }, additionalProperties: false },
      props: {}, render: ({ label }) => <span>{label ?? '${element}'}</span> });`;
}

function rendererLinkFiles() {
  return {
    ...rendererStyleFiles(),
    [`${web}/specs/zeta.mockup.tsx`]: component("web-zeta"),
    [uiAlpha]: component("ui-alpha"),
    [`${web}/specs/embedded.screen.html`]:
      "---\ntitle: Embedded\n---\n<ui-alpha></ui-alpha>",
    [`${web}/specs/mixed.screen.html`]: `---\ntitle: Mixed\n---\n<ui-alpha></ui-alpha><web-zeta></web-zeta><ui-alpha mokly-instance="another"></ui-alpha>`,
    [`${web}/specs/conditional.screen.html`]: `---\ntitle: Conditional\n---\n<ui-alpha></ui-alpha><web-zeta mokly-viewport="desktop"></web-zeta>`,
    ...plainScreen,
  };
}

async function readServedView(
  url: string,
  route: string,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(`${url}/${currentDocumentPath(route)}`, {
    signal,
  });
  assert.equal(response.status, 200, route);
  return response.text();
}

test("HTML links the renderer sheets of its React content in folder order, and plain HTML keeps the standard link", async (context) => {
  const root = await consumer(context, rendererLinkFiles());
  await build(root, buildArgs, "plain", context.signal);

  const embedded = await generated(root, view("embedded"));
  const uiCss = await generated(root, uiRoute);
  assert.ok(uiCss.includes(`.${rendererClass(embedded)} {`), uiCss);
  assert.match(uiCss, /color: maroon/u);

  const entryLinks = (read: (route: string) => Promise<string>) =>
    Promise.all(
      ["embedded", "mixed", "conditional", "plain", "ui"].map(async (entry) =>
        stylesheetLinks(await read(view(entry))),
      ),
    );
  const initial = await entryLinks((route) => generated(root, route));
  assert.deepEqual(initial, [
    [uiRoute],
    [legacyRoute, uiRoute],
    [legacyRoute, uiRoute],
    [legacyRoute],
    [uiRoute, moduleRoute(uiScreen)],
  ]);

  // Serve retires its worker after 500 renders. Distinct props prevent fragment reuse.
  const uses = Array.from(
    { length: 501 },
    (_, index) =>
      `<ui-alpha mokly-instance="sample-${index}" label="Sample ${index}"></ui-alpha>`,
  );
  await write(
    root,
    `${web}/specs/replayed.screen.html`,
    `---\ntitle: Replayed\n---\n${uses.join("\n")}`,
  );
  const running = await serve(context, root, process.env, ["--debug-timings"]);
  const url = await running.ready();
  const read = (route: string) => readServedView(url, route, running.signal);
  const replayed = await read(view("replayed"));
  const served = await entryLinks(read);
  await running.close();

  const records = timings(running.output.stderr);
  const compilers = records.filter(
    ({ stage, event }) => stage === "sidecar.bundle" && event === "end",
  );
  assert.equal(compilers.length, 1);
  const renderers = records.filter(
    ({ stage, event, kind }) =>
      stage === "sidecar.render" && event === "end" && kind === "component",
  );
  assert.ok(
    renderers.some(({ pid }) => pid !== compilers[0]?.pid),
    "A worker must render a component from the replayed recipe",
  );
  assert.deepEqual(served, initial);
  assert.deepEqual(stylesheetLinks(replayed), initial[0]);
});

test("a first React folder without renderer CSS leaves the standard route absent", async (context) => {
  const root = await consumer(context, {
    ...aliasedRendererStyleFiles("js"),
    ...plainScreen,
  });
  await build(root, buildArgs, "plain", context.signal);

  await assert.rejects(generated(root, legacyRoute), { code: "ENOENT" });
  assert.deepEqual(stylesheetLinks(await generated(root, view("plain"))), []);
  assert.deepEqual(stylesheetLinks(await generated(root, view("ui"))), [
    uiRoute,
  ]);
  assert.match(await generated(root, uiRoute), /color: maroon/u);
});

test("a cross-folder JSX wrapper and HTML custom element link the stylesheets of their renderers", async (context) => {
  const root = await consumer(context, {
    ...aliasedRendererStyleFiles("css"),
    [uiAlpha]: component("ui-alpha"),
    [webScreen]: `import React from 'react';
      import { defineScreen } from '@mokly/mokly';
      import Alpha from '../../ui/specs/alpha.mockup.tsx';
      export default defineScreen({ title: 'Web', description: '', relatedDocs: [],
        render: () => <Alpha.Component label="From JSX" /> });`,
    [`${web}/specs/embedded.screen.html`]:
      '---\ntitle: Embedded\n---\n<ui-alpha label="From HTML"></ui-alpha>',
  });
  await build(root, buildArgs, "plain", context.signal);

  const wrapper = await generated(root, view("web"));
  assert.match(wrapper, /<span>From JSX<\/span>/u);
  assert.deepEqual(stylesheetLinks(wrapper), [legacyRoute]);
  const embedded = await generated(root, view("embedded"));
  assert.match(embedded, /<span>From HTML<\/span>/u);
  assert.deepEqual(stylesheetLinks(embedded), [uiRoute]);
});

test("editing a linked renderer stylesheet moves the HTML document key in Serve", async (context) => {
  const root = await consumer(context, rendererLinkFiles());
  const running = await serve(context, root, process.env, [], true);
  const url = await running.ready();
  const read = (route: string) => readServedView(url, route, running.signal);
  const before = await completed(url, running.signal, "embedded");
  const beforeLinks = stylesheetLinks(await read(view("embedded")));
  await write(root, uiInk, ".renderer-ink { color: olive }");
  const after = await completed(url, running.signal, "embedded", fetch, {
    afterRevision: before.index.revision,
  });
  const keys = ({ index }: typeof before) => {
    const entry = readCatalogueIndex(index).screens.find(
      ({ path }) => path === "embedded",
    );
    assert.ok(entry);
    return entry.views.map(({ documentKey }) => documentKey);
  };
  assert.notDeepEqual(keys(after), keys(before));
  assert.deepEqual(beforeLinks, [uiRoute]);
  assert.deepEqual(stylesheetLinks(await read(view("embedded"))), beforeLinks);
  assert.match(await read(uiRoute), /color: olive/u);
  await running.close();
});
