import assert from "node:assert/strict";
import { test } from "node:test";

import { useCompareModes } from "../src/shell/compare_modes.js";
import { ComparisonEnvironmentProvider } from "../src/shell/comparison_context.js";
import { memoryScrollTogether } from "../src/shell/comparison_scroll_preference.js";
import type { WorkspaceComparison } from "../src/shell/workspace_comparison.js";

import { commandView, press } from "./shell_command_fixture.js";

function Comparison({
  controller,
  selected,
}: {
  controller: WorkspaceComparison["controller"];
  selected: boolean;
}) {
  return useCompareModes({
    compare: {
      canvas: {
        comparison: controller,
        entryId: "home",
        entryKind: "screen",
        frames: [],
        plans: new Map(),
        sideKey: undefined,
      },
      compared: undefined,
      controller,
      outcomes: [],
    },
    eligible: true,
    removedScreen: false,
    selected,
    status: "Changed",
  });
}

test("s and r act only on the shown comparison, and Refresh waits for a generation", (t) => {
  const show = commandView(t);
  const scrollTogether = memoryScrollTogether();
  let renewals = 0;
  const url = "https://catalogue.test/";
  const comparison = (
    mode: WorkspaceComparison["controller"]["mode"],
    selected: boolean,
    loaded = false,
  ) =>
    show(
      <ComparisonEnvironmentProvider
        environment={{
          baseUrl: url,
          delivery: () => ({ kind: "live" }),
          fetch: () => {
            throw new Error("Unexpected read");
          },
          scrollTogether,
        }}
      >
        <Comparison
          controller={{
            busy: false,
            comparedFrame: undefined,
            mode,
            ...(loaded ? { generations: new Map([["home", { url }]]) } : {}),
            refresh: () => {
              renewals += 1;
            },
            retry() {},
            selectMode() {},
            setComparedFrame() {},
          }}
          selected={selected}
        />
      </ComparisonEnvironmentProvider>,
    );
  comparison("side", false, true);
  assert.equal(press("s"), false);
  assert.equal(press("r"), false);
  comparison("current", true, true);
  assert.equal(press("s"), false);
  assert.equal(press("r"), false);
  comparison("side", true);
  assert.equal(press("s"), true);
  assert.equal(scrollTogether.read(), false);
  assert.equal(press("r"), false);
  comparison("side", true, true);
  assert.equal(press("s"), true);
  assert.equal(scrollTogether.read(), true);
  assert.equal(press("r"), true);
  assert.equal(press("r", { repeat: true }), false);
  assert.equal(renewals, 1);
});
