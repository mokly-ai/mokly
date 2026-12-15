import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import type { BundleResult } from "../packages/mokly/src/generated/sidecar/BundleResult.js";
import type { RenderResult } from "../packages/mokly/src/generated/sidecar/RenderResult.js";
import type { ViteCssResult } from "../packages/mokly/src/generated/sidecar/ViteCssResult.js";

import { reviewFixture } from "./fixtures/vite_review.js";
import { installBindings } from "./helpers/sidecar.js";
import { withoutUsageMarkers } from "./helpers/story_use_render.js";

test("a kept Vite worker adds and removes story transforms across a stylesheet request", async (context) => {
  const fixture = await reviewFixture(context);
  const screen = "src/review.mockup.tsx";
  const story = "stories/Badge.stories.tsx";
  const stylesheet = "styles/review.css";
  const setup = { ...fixture.params, entryFiles: [screen], storiesFiles: [] };
  await fixture.write(stylesheet, ".review { color: teal }");
  await fs.mkdir(path.join(fixture.root, "stories"));
  await fixture.write(
    "src/Badge.tsx",
    "export function Badge() { return <b>Badge</b>; }",
  );
  await fixture.write(
    screen,
    `import { defineScreen } from "@mokly/mokly";
    import { Badge } from "./Badge.js";
    export default defineScreen({ title: "Review", description: "", relatedDocs: [], render() {
      const child = <Badge />;
      return <section data-original={String(child.type === Badge)}>{child}</section>;
    } });`,
  );
  async function render(storiesFiles: string[]) {
    const { generation } = await fixture.sidecar.call<BundleResult>("bundle", {
      ...setup,
      storiesFiles,
    });
    const handle = `${screen}#default`;
    await fixture.sidecar.call("cssModules", { generation, classMaps: {} });
    const bindings = await installBindings(fixture.sidecar, generation);
    return fixture.sidecar.call<RenderResult>("renderScreen", {
      generation,
      handle,
      entry: bindings[handle],
      props: {},
      viewport: "mobile",
      colorScheme: "light",
    });
  }
  const plain = await render([]);
  assert.equal(
    plain.html,
    '<section data-original="true"><b>Badge</b></section>',
  );
  assert.deepEqual(plain.instances, []);
  await fixture.write(
    story,
    `import { Badge } from "../src/Badge.js";
    export default { title: "Badge", component: Badge };
    export const Primary = { render: () => <Badge /> };`,
  );
  async function checkTracked() {
    const recorded = await render([story]);
    assert.equal(withoutUsageMarkers(recorded.html), plain.html);
    assert.deepEqual(
      recorded.instances.map(({ id }) => id),
      ["Badge"],
    );
  }
  await context.test(
    "adding the first story preserves the element type and records the use",
    checkTracked,
  );
  const css = await fixture.sidecar.call<ViteCssResult>("transformViteCss", {
    setup,
    stylesheet,
    file: path.join(fixture.root, stylesheet),
  });
  assert.match(css.text, /color: teal/u);
  await context.test(
    "a stylesheet request retains the story transform",
    checkTracked,
  );
  await fs.unlink(path.join(fixture.root, story));
  const removed = await render([]);
  assert.equal(removed.html, plain.html);
  assert.deepEqual(removed.instances, []);
  await fixture.sidecar.call("shutdown");
});
