import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, renderHook } from "@testing-library/react";

import type { ViewerAddress } from "../../viewer/entry";
import { useViewerEntry } from "../../viewer/use-viewer-entry";

import { referenceEntryFixture, shownId } from "./reference-entry-fixture";

/*
 * A short address keeps the publication that it shows while the same
 * reference resolves again in the same page. View latest shows another one in
 * its place, and another reference shows its own. Coming back from another
 * reference resolves again.
 */

test("a branch address keeps its shown publication through a new resolution until View latest, and resolves again after another reference", async (t) => {
  const app = referenceEntryFixture(t);
  const main = { kind: "branch", name: "main" } as const;
  const topic = { kind: "branch", name: "topic" } as const;
  const draft = { kind: "branch", name: "draft" } as const;
  app.publish("p1", main);
  app.publish("t1", topic);
  const address = (
    ref: typeof main | typeof topic | typeof draft,
    allowed = true,
  ) =>
    ({
      projectId: app.projectId,
      ref,
      publishingAllowed: allowed,
    }) satisfies ViewerAddress;
  const hook = renderHook(
    ({ at }: { at: ViewerAddress }) => useViewerEntry(at, { kind: "off" }),
    { initialProps: { at: address(main) } },
  );
  t.after(hook.unmount);
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "p1");

  app.publish("p2", main);
  // The plan is part of the entry's key, so its change resolves again.
  hook.rerender({ at: address(main, false) });
  assert.equal(shownId(hook.result.current.entry), "p1");
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "p1");
  assert.deepEqual(app.reads, [
    "branches",
    "publication:p1",
    "branches",
    "publication:p2",
  ]);

  const show = hook.result.current.showPublication;
  assert.ok(show);
  await act(async () => show("p2"));
  assert.equal(shownId(hook.result.current.entry), "p2");

  // A reference with no ready publication holds nothing. Coming back from it
  // resolves again, so the newer publication shows.
  hook.rerender({ at: address(draft, false) });
  await act(async () => undefined);
  assert.equal(hook.result.current.entry.kind, "unpublished");
  app.publish("p3", main);
  hook.rerender({ at: address(main, false) });
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "p3");

  hook.rerender({ at: address(topic, false) });
  await act(async () => undefined);
  assert.equal(shownId(hook.result.current.entry), "t1");
});
