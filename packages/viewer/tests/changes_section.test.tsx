import assert from "node:assert/strict";
import test from "node:test";

import { EntryChangesSection } from "../src/shell/changes_section.js";
import { ChangesStartProvider } from "../src/shell/changes_start.js";
import { useCompareModes } from "../src/shell/compare_modes.js";
import type { CanvasComparisonController } from "../src/shell/comparison_compared_frame.js";
import { useShellRoot, type ShellElements } from "../src/shell/root_context.js";
import type { ComparisonGenerations } from "../src/shell/use_comparison.js";
import type { WorkspaceComparison } from "../src/shell/workspace_comparison.js";

import {
  fakeAdapter,
  ORIGIN,
  registerDom,
  renderInShell,
} from "./canvas_frame_fixture.js";

/** A variant set whose own example's row is unmodified. */
const SET = "components/action";
/** A changed saved variant of the set. */
const OUTLINE = "components/action/outline";

/** The shell's elements, as the last render read them. */
let elements: ShellElements | undefined;

function Probe() {
  elements = useShellRoot()?.elements;
  return null;
}

test("the Changes section holds the host's content, the modes, then the details, and the shell leaves the host's content to the host", (t) => {
  registerDom(t);
  const { adapter } = fakeAdapter();
  const view = renderInShell(
    adapter,
    "product/browse/home",
    <ChangesStartProvider content={<button type="button">Re-run check</button>}>
      <EntryChangesSection
        details={<button type="button">Details</button>}
        modes={<p>Modes</p>}
      />
      <Probe />
    </ChangesStartProvider>,
  );
  const section = view.container.querySelector(
    '[data-inspect-section="changes"]',
  );
  assert.ok(section);
  assert.deepEqual(
    [...section.querySelector(".mbk-changes")!.children].map(
      (part) => part.textContent,
    ),
    ["Re-run check", "Modes", "Details"],
  );
  const [host, details] = section.querySelectorAll("button");
  assert.ok(host && details && elements);
  assert.deepEqual(
    [elements.inHostSlot(host), elements.inHostSlot(details)],
    [true, false],
  );
  view.unmount();
});

/**
 * The set's compare in Overlay, whose routed row has no generation, with the
 * generations of the rows that compare.
 */
function setComparison(
  generations: ComparisonGenerations | undefined,
): WorkspaceComparison {
  const controller: CanvasComparisonController = {
    busy: false,
    comparedFrame: undefined,
    ...(generations ? { generations } : {}),
    mode: "overlay",
    refresh: () => undefined,
    retry: () => undefined,
    selectMode: () => undefined,
    setComparedFrame: () => undefined,
  };
  return {
    canvas: {
      comparison: controller,
      entryId: SET,
      entryKind: "component",
      frames: [],
      plans: new Map(),
      sideKey: undefined,
    },
    compared: [],
    controller,
    outcomes: [],
  };
}

/** The compare modes that the set's Changes section holds. */
function SetModes({ generations }: { generations?: ComparisonGenerations }) {
  return useCompareModes({
    compare: setComparison(generations),
    offered: true,
    selected: true,
  });
}

test("Refresh shows while the comparison holds a row's generation, also when the routed row has none", (t) => {
  registerDom(t);
  const { adapter } = fakeAdapter();
  const refresh = (container: HTMLElement) =>
    container.querySelectorAll('button[aria-label="Refresh comparison"]')
      .length;
  const view = renderInShell(adapter, SET, <SetModes />);
  assert.equal(refresh(view.container), 0, "before any row loaded");
  const loaded = new Map([
    [OUTLINE, { url: `${ORIGIN}/mokly-viewer/diffs/generations/outline/` }],
  ]);
  view.rerender(<SetModes generations={loaded} />);
  assert.equal(refresh(view.container), 1, "once a changed row loaded");
  view.unmount();
});
