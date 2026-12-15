import assert from "node:assert/strict";
import test from "node:test";

import {
  moduleRoute,
  renderer,
  stylesheetLinks,
} from "./fixtures/storybook_renderer_styles.js";
import { reactViteMain } from "./fixtures/storybook_vite.js";
import { generated } from "./fixtures/vite_stylesheets.js";
import { consumer } from "./helpers/mokly_serve.js";
import { build } from "./helpers/static_changes.js";

const web = "packages/web/.storybook";
const site = "apps/site";

function screen(title: string) {
  return `import React from 'react';
    import { defineScreen } from '@mokly/mokly';
    export default defineScreen({ title: ${JSON.stringify(title)}, description: '', relatedDocs: [],
      render: () => <p>${title}</p> });`;
}

test("a renderer that a Storybook part and later app setup parts share delivers a copy at the route of each setup", async (context) => {
  const root = await consumer(context, {
    "package.json": '{"type":"module"}',
    "mokly.config.json": JSON.stringify({
      compiler: "vite",
      parts: [
        { renderer, roots: [{ dir: "specs/web" }], storybook: web },
        { dir: site, renderer: `../../${renderer}`, roots: [{ dir: "specs" }] },
        { renderer, roots: [{ dir: "specs/root" }] },
      ],
    }),
    [renderer]: `import React from 'react';
      import './renderer.css';
      export default ({ node }) => <main className="renderer-ink">{node}</main>;`,
    "src/renderer.css": ".renderer-ink { color: maroon }",
    [`${web}/main.ts`]: reactViteMain,
    "specs/web/web.mockup.tsx": screen("Web"),
    [`${site}/specs/site.mockup.tsx`]: screen("Site"),
    "specs/root/root.mockup.tsx": screen("Root"),
  });
  await build(
    root,
    ["--no-changes", "--strict", "--sidecars=1"],
    "plain",
    context.signal,
  );

  // The Storybook graph comes first, then the app setups of `apps/site` and of
  // the repository root, whose base folder is the escape of an empty segment.
  for (const [entry, route] of [
    ["web", moduleRoute(renderer)],
    ["site", moduleRoute(`${site}/vite-app/${renderer}`)],
    ["root", moduleRoute(`x~/vite-app/${renderer}`)],
  ] as const) {
    const html = await generated(root, `${entry}/index.mobile.html`);
    assert.deepEqual(stylesheetLinks(html), [route], entry);
    assert.match(await generated(root, route), /color: maroon/u, route);
  }
});
