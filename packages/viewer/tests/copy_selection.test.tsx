import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { InstanceBoundary } from "@mokly/frame";

import { frameInstanceRef } from "../src/shell/frame_instances.js";
import { scrollToInstanceForHost } from "../src/shell/host_instance_scrolls.js";
import { workspaceHighlightLabels } from "../src/shell/workspace_inspection_labels.js";

import {
  BADGE,
  badgeShows,
  BOX,
  renderCopies,
  TOOLBAR,
  WORKSPACE,
} from "./copy_selection_fixture.js";
import { flush } from "./data_fakes.js";
import { deferred } from "./frame_inspection_fixture.js";

const badgeCopy = (copy: string, frame = "components/action:light") => ({
  kind: "instance",
  frame,
  key: BADGE,
  copy,
});

test("the label of a key whose first copy shows no box stands at the later copy's box, and a press on it selects that copy", async (t) => {
  const { plan, seen, session } = await renderCopies(t, async () => []);
  const labels = workspaceHighlightLabels(WORKSPACE, [
    { boundaries: badgeShows("r-5"), keys: [BADGE], session },
  ]);
  assert.deepEqual(
    labels.map(({ copy, key, left, top }) => ({ copy, key, left, top })),
    [{ copy: "r-5", key: BADGE, left: BOX.x, top: BOX.y - 22 }],
  );
  act(() => seen.views!.selectLabel(session, BADGE, labels[0]!.copy));
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-5", plan.key));
});

test("a route keeps the first copy until the frame's first boundary list after the selection, then takes the first copy that shows a box", async (t) => {
  const list = deferred<readonly InstanceBoundary[]>();
  const route = `?viewport=desktop&scheme=light&instance=${BADGE}`;
  const { scrolls, seen } = await renderCopies(t, () => list.promise, route);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-3"));
  list.resolve(badgeShows("r-5"));
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-5"));
  assert.deepEqual(scrolls, []);
});

test("a route whose boundary list shows no box keeps the first copy", async (t) => {
  const route = `?viewport=desktop&scheme=light&instance=${BADGE}`;
  const empty = badgeShows("r-5").map((boundary) => ({
    ...boundary,
    ranges: boundary.ranges.map(({ id }) => ({ id, boxes: [] })),
  }));
  const { seen } = await renderCopies(t, async () => empty, route);
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-3"));
});

test("a route whose boundary list request fails keeps the first copy", async (t) => {
  const route = `?viewport=desktop&scheme=light&instance=${BADGE}`;
  const failed = async (): Promise<readonly InstanceBoundary[]> => {
    throw new Error("The frame is gone.");
  };
  const { seen } = await renderCopies(t, failed, route);
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-3"));
  assert.equal(seen.picks!.state.listRequest, undefined);
});

test("the host's scroll to the selected instance moves the chosen copy to the copy that shows after it, and a scroll to another instance leaves the selection", async (t) => {
  let shown: "r-3" | "r-5" = "r-3";
  const { plan, registry, scrolls, seen, session } = await renderCopies(
    t,
    async () => badgeShows(shown),
  );
  act(() => seen.picks!.selectInstance(plan.key, BADGE, false));
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-3", plan.key));
  shown = "r-5";
  await act(() =>
    scrollToInstanceForHost(registry, frameInstanceRef(session, BADGE)!),
  );
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-5", plan.key));
  // Only the Badge's own scroll moves its copy.
  shown = "r-3";
  await act(() =>
    scrollToInstanceForHost(registry, frameInstanceRef(session, TOOLBAR)!),
  );
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-5", plan.key));
  assert.deepEqual(scrolls, [BADGE, TOOLBAR]);
});
