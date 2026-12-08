import assert from "node:assert/strict";
import test from "node:test";

import type { ComponentInstanceRecord } from "../packages/model/dist/index.js";

import { appearanceViolations } from "./helpers/design_appearance_views.js";
import {
  inventoryViolations,
  libraryViolations,
  reachabilityViolations,
  scopeViolations,
} from "./helpers/design_catalogue_checks.js";
import { highlightViolations } from "./helpers/design_highlight.js";
import { nestedLabelViolations } from "./helpers/design_label_places.js";
import {
  layersHeadLines,
  layersRows,
  loadingLayersViolations,
  selectedLayersRows,
} from "./helpers/design_layers.js";
import { layersMarkViolations } from "./helpers/design_layers_marks.js";
import {
  expectationViolations,
  tagViolations,
} from "./helpers/design_link_checks.js";
import { reasonViolations } from "./helpers/design_reasons.js";
import {
  adoptionViolations,
  componentSheetViolations,
  keyboardStopViolations,
  linkViolations,
  scriptViolations,
} from "./helpers/design_rules.js";
import { bypassViolations } from "./helpers/design_sources.js";
import { viewFactViolations } from "./helpers/design_view_facts.js";
import { fileFixture } from "./helpers/file_fixture.js";
import { serveExample } from "./helpers/served_design.js";

// The design catalogue checks of the design component, component library,
// component design, and design links contracts, over one served example.

/**
 * One Serve of the example for the file. Teardown drains its process group,
 * also after a failed setup, and a run that selects no served test starts no
 * Serve.
 */
const served = fileFixture((owner) =>
  // An expected-state allowance: Serve renders every view of the example.
  serveExample(owner, AbortSignal.timeout(300_000)),
);
/** The first test that reads the catalogue waits for the shared setup. */
const setup = { timeout: 600_000 };

test("composition outside the library uses the registered components", () => {
  assert.deepEqual(bypassViolations(), []);
});

test(
  "design screens match the frozen inventory in both viewports",
  setup,
  async () => {
    assert.deepEqual(inventoryViolations(await served()), []);
  },
);

test(
  "shared components keep their pages, saved variants, and consumers",
  setup,
  async () => {
    assert.deepEqual(libraryViolations(await served()), []);
  },
);

test(
  "each design view records the shared components of its family",
  setup,
  async () => {
    assert.deepEqual(adoptionViolations(await served()), []);
  },
);

test(
  "nested and caller-owned instances keep their owner chains",
  setup,
  async () => {
    const catalogue = await served();
    const usage = (path: string) =>
      catalogue.details.get(path)!.views.map(({ usage }) => {
        assert.ok(usage.status === "ready", path);
        return usage.instances;
      });
    const of = (id: string, instances: readonly ComponentInstanceRecord[]) =>
      instances.filter(
        (instance) => instance.componentId === `design/library/${id}`,
      );
    // The open tag picker of the Canvas search.
    for (const instances of usage("design/canvas/search/tags")) {
      const byKey = new Map(
        instances.map((instance) => [instance.key, instance]),
      );
      const owner = (instance?: ComponentInstanceRecord) =>
        instance?.owner.kind === "instance"
          ? byKey.get(instance.owner.instanceKey)
          : undefined;
      const chip = of("controls/tag-chip", instances).find(
        (instance) => instance.owner.kind === "instance",
      );
      const picker = owner(chip);
      assert.equal(picker?.componentId, "design/library/controls/tag-picker");
      assert.equal(owner(picker)?.componentId, "design/library/chrome/top-bar");
    }
    // The Canvas use case: its step frames in encounter order, each with its
    // step's number, its title and the screen that the title opens. Every
    // frame of a step comes before the next step's frames, and the artboard
    // owns each frame.
    for (const instances of usage("design/canvas/flows/tour")) {
      const frames = of("canvas/canvas-frame", instances).sort(
        (a, b) => a.order - b.order,
      );
      const steps = frames.map(({ props }) =>
        JSON.stringify([props.step, props.label, props.screenDestination]),
      );
      assert.deepEqual(
        steps.filter((step, index) => step !== steps[index - 1]),
        [
          [
            ["number", "1"],
            ["string", "Welcome"],
            ["string", "design/canvas/overview"],
          ],
          [
            ["number", "2"],
            ["string", "Details"],
            ["string", "design/canvas/outcomes/added"],
          ],
        ].map((step) => JSON.stringify(step)),
      );
      for (const frame of frames) assert.equal(frame.owner.kind, "entry");
    }
  },
);

test(
  "the Layers tree counts its components and lists component rows alone without element details",
  setup,
  async () => {
    const catalogue = await served();
    const views = (path: string) =>
      catalogue.views.filter((view) => view.path === path);
    // The standalone sample counts Welcome's four instances of two
    // components.
    for (const view of views("design/library/inspector/layers-tree"))
      assert.deepEqual(
        layersHeadLines(view),
        ["4 instances · 2 components"],
        view.route,
      );
    // A frame without element details lists its component rows alone, each
    // under the component that holds it on the page.
    for (const view of views("design/canvas/layers/components"))
      assert.deepEqual(
        layersRows(view),
        [
          { kind: "component", depth: 0, name: "Action · details" },
          { kind: "component", depth: 0, name: "Toolbar · toolbar" },
          { kind: "component", depth: 1, name: "Action · primary" },
          { kind: "component", depth: 1, name: "Action · secondary" },
        ],
        view.route,
      );
    // While element details load, each copy of Inspect lists the component
    // rows alone, and its Layers head and Selection section say so.
    assert.deepEqual(loadingLayersViolations(catalogue), []);
  },
);

test(
  "a selection opens and marks its own row in the Layers tree, whatever its kind",
  setup,
  async () => {
    const catalogue = await served();
    // Each Inspect copy marks only the row of a selected instance or element.
    assert.deepEqual(layersMarkViolations(catalogue), []);
    const views = (path: string) =>
      catalogue.views.filter((view) => view.path === path);
    // The selected link of View details shows its text element. A phone
    // closes the sheet and names the link in the pill, so the desktop draws
    // the tree.
    for (const view of views("design/canvas/layers/element").filter(
      ({ viewport }) => viewport === "desktop",
    ))
      assert.deepEqual(
        selectedLayersRows(view),
        [
          { kind: "element", depth: 5, name: "a.firna-view" },
          { kind: "element", depth: 6, name: "div.firna-text" },
        ],
        view.route,
      );
    // On a frame without element details, the selected Toolbar shows the
    // two Actions that it holds.
    for (const view of views("design/canvas/elements/unavailable"))
      assert.deepEqual(
        selectedLayersRows(view),
        [
          { kind: "component", depth: 0, name: "Toolbar · toolbar" },
          { kind: "component", depth: 1, name: "Action · primary" },
          { kind: "component", depth: 1, name: "Action · secondary" },
        ],
        view.route,
      );
  },
);

test(
  "each view links exactly the stylesheets of the components it renders",
  setup,
  async () => {
    assert.deepEqual(componentSheetViolations(await served()), []);
  },
);

test("shared design stylesheets keep their route scopes", setup, async () => {
  assert.deepEqual(scopeViolations(await served()), []);
});

test("served view documents run no scripts", setup, async () => {
  assert.deepEqual(scriptViolations(await served()), []);
});

test(
  "every link opens an entry through one portable focus stop",
  setup,
  async () => {
    assert.deepEqual(linkViolations(await served()), []);
  },
);

test("no design keyboard stop opens nothing", setup, async () => {
  assert.deepEqual(keyboardStopViolations(await served()), []);
});

test(
  "each artboard draws Highlight components in the shell's state",
  setup,
  async () => {
    const catalogue = await served();
    assert.deepEqual(highlightViolations(catalogue), []);
    assert.deepEqual(nestedLabelViolations(catalogue), []);
  },
);

test(
  "each Canvas view names and paints the scheme it was rendered for",
  setup,
  async () => {
    assert.deepEqual(appearanceViolations(await served()), []);
  },
);

test(
  "each Canvas design reads one sentence per depicted reason",
  setup,
  async () => {
    assert.deepEqual(reasonViolations(await served()), []);
  },
);

test(
  "each control family opens its specified destinations",
  setup,
  async () => {
    assert.deepEqual(expectationViolations(await served()), []);
  },
);

test(
  "Welcome's tag states agree on query, picker, chips, and rows",
  setup,
  async () => {
    assert.deepEqual(tagViolations(await served()), []);
  },
);

test(
  "Props retries and Storybook Details show the expected values",
  setup,
  async () => {
    assert.deepEqual(viewFactViolations(await served()), []);
  },
);

test(
  "an artboard link or the catalogue tree reaches every design screen",
  setup,
  async () => {
    assert.deepEqual(reachabilityViolations(await served()), []);
  },
);
