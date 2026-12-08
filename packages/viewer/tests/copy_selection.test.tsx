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

test("the label of a key whose first copy shows no box stands at the later copy's box and names that copy", async (t) => {
  const { session } = await renderCopies(t, async () => []);
  const labels = workspaceHighlightLabels(WORKSPACE, [
    { boundaries: badgeShows("r-5"), keys: [BADGE], session },
  ]);
  assert.deepEqual(
    labels.map(({ copy, key, left, top }) => ({ copy, key, left, top })),
    [{ copy: "r-5", key: BADGE, left: BOX.x, top: BOX.y - 22 }],
  );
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

test("a boundary list that comes after the frame adopted new usage counts as failed, so the copy stays", async (t) => {
  const list = deferred<readonly InstanceBoundary[]>();
  const route = `?viewport=desktop&scheme=light&instance=${BADGE}`;
  const { seen, session } = await renderCopies(t, () => list.promise, route);
  session.usageRevision += 1;
  list.resolve(badgeShows("r-5"));
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-3"));
});

test("a failed boundary list after a host scroll keeps a chosen copy that is not the first copy", async (t) => {
  const failed = async (): Promise<readonly InstanceBoundary[]> => {
    throw new Error("The frame is gone.");
  };
  const { plan, registry, seen, session } = await renderCopies(t, failed);
  act(() => seen.picks!.selectInstance(plan.key, BADGE, false, "r-5"));
  await act(() =>
    scrollToInstanceForHost(registry, frameInstanceRef(session, BADGE)!),
  );
  await act(flush);
  assert.deepEqual(seen.picks!.state.selected, badgeCopy("r-5", plan.key));
  assert.equal(seen.picks!.state.listRequest, undefined);
});
