import assert from "node:assert/strict";
import test from "node:test";

import {
  storyMetas,
  storyUseFixture,
  withoutUsageMarkers,
} from "./helpers/story_use_render.js";

for (const vite of [false, true]) {
  test(`${vite ? "Vite" : "esbuild"} records a story use through two wrapper levels in either direction`, async (context) => {
    const fixture = await storyUseFixture(context, {
      "views.tsx": `import { memo, forwardRef } from "react";
        export function Body(_props, _ref) { return <b>Body</b>; }
        export const Nested = memo(forwardRef(Body));
        export function Inner(_props, _ref) { return <i>Inner</i>; }
        export const Outer = memo(forwardRef(Inner));`,
      "screen.mockup.tsx": `import { defineScreen } from "@mokly/mokly";
        import { Body, Outer } from "./views.js";
        export default defineScreen({ title: "Wrapper chain", description: "", relatedDocs: [],
          render: () => <section><Body /><Outer /></section> });`,
      ...storyMetas("./views.js", ["Nested", "Inner"]),
    });
    const result = await (await fixture.compile(vite)).screen();
    assert.deepEqual(
      result.instances.map(({ componentPath }) => componentPath),
      ["Nested", "Inner"],
    );
    assert.equal(
      withoutUsageMarkers(result.html),
      "<section><b>Body</b><i>Inner</i></section>",
    );
  });
}
