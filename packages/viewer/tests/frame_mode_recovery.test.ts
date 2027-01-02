/**
 * The return of a highlight after a failed operation, while the frames, the
 * shown tab, and the claims change: one mode works at a time, and the end of
 * either owner ends the return.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { FrameError } from "@mokly/frame/internal";

import { presentWorkspaceInspection } from "../src/shell/workspace_inspection_runtime.js";

import { deferred, reference, settled } from "./frame_inspection_fixture.js";
import {
  REFUSED,
  frame,
  outcomeOf,
  shownHighlight,
} from "./frame_modes_fixture.js";

type Fixture = Awaited<ReturnType<typeof shownHighlight>>;

/** How many turns of the microtask queue a race of two calls can take. */
const TURNS = Array.from({ length: 16 }, (_value, turns) => turns);

async function turns(count: number) {
  for (let turn = 0; turn < count; turn += 1) await Promise.resolve();
}

/** A highlight of `second` that its frame refuses. */
function refusedHighlight({ second }: Fixture) {
  second.answers.highlight = deferred();
  second.answers.highlight.reject(new FrameError("limit"));
  return outcomeOf(second.highlight());
}

/** Fail a highlight of `second` while `first` holds its own mode's return. */
async function heldReturn() {
  const fixture = await shownHighlight();
  const held = deferred<void>();
  fixture.first.answers.highlight = held;
  const outcome = refusedHighlight(fixture);
  await setImmediate();
  assert.deepEqual(fixture.first.modes, ["off", "highlight"]);
  return { ...fixture, held, outcome };
}

test("a highlight waits for no hidden frame of a highlight that it replaced before it showed", async () => {
  const { claim, first, inspection, second } = await shownHighlight();
  inspection.release(claim);
  first.answers.highlight = deferred();
  const older = outcomeOf(first.highlight());
  await setImmediate();
  first.answers.off = deferred();
  const newer = outcomeOf(second.highlight());
  await setImmediate();
  assert.deepEqual(
    [await settled(older), await settled(newer)],
    ["disposed", "resolved"],
  );
  assert.equal(second.modes.at(-1), "highlight");
});

test("a shown frame that keeps the mode of a failed highlight brings the highlight before it to its end", async () => {
  const { first, inspection, registry, second } = await shownHighlight(true);
  const third = frame(registry, "third", true);
  second.session.mounted!.highlight = async (_keys, mode) => {
    second.modes.push(mode);
    if (mode === "off" && second.modes.includes("highlight")) await REFUSED();
  };
  third.answers.highlight = deferred();
  third.answers.highlight.reject(new FrameError("limit"));
  const sessions = [second.session, third.session];
  assert.equal(
    await outcomeOf(
      inspection.highlightInstances(sessions.map(reference), sessions),
    ),
    "limit",
  );
  assert.equal(inspection.getSnapshot().active, undefined);
  assert.equal(first.modes.at(-1), "off");
});

test("a clear that ends ends no claim that another owner took meanwhile", async () => {
  for (const count of TURNS) {
    const { first, inspection } = await shownHighlight();
    first.answers.off = deferred();
    const cleared = outcomeOf(inspection.highlightInstances([]));
    first.answers.off.resolve();
    await turns(count);
    const newer = inspection.claim("workspace");
    await cleared;
    assert.equal(inspection.current(newer), true, `after ${count} turns`);
  }
});

test("the release of a highlight that comes back ends its return", async () => {
  const { claim, first, inspection, outcome } = await heldReturn();
  inspection.release(claim);
  assert.equal(await settled(outcome), "limit");
  assert.equal(inspection.getSnapshot().active, undefined);
  assert.equal(first.modes.at(-1), "off");
});

test("a highlight that is released just before it is back stays released", async () => {
  for (const count of TURNS) {
    const { claim, first, held, inspection, outcome } = await heldReturn();
    held.resolve();
    await turns(count);
    inspection.release(claim);
    assert.equal(await outcome, "limit");
    assert.equal(inspection.shows(claim), false, `after ${count} turns`);
    assert.equal(first.modes.at(-1), "off");
  }
});

test("a change of the tab while a highlight comes back gives its frame the mode of the new tab", async () => {
  const { claim, first, held, inspection, outcome } = await heldReturn();
  inspection.highlightModes.showBrowse(true);
  held.resolve();
  assert.equal(await outcome, "limit");
  assert.equal(inspection.current(claim), true);
  assert.equal(first.modes.at(-1), "off");
});

test("a highlight that comes back asks again for a mode that the frame did not confirm", async () => {
  const { claim, first, held, inspection, outcome, registry } =
    await heldReturn();
  // The next highlight fails before it sends a mode.
  const third = frame(registry, "third");
  third.session.ready = Promise.reject(new FrameError("limit"));
  delete first.answers.highlight;
  assert.equal(await outcomeOf(third.highlight()), "missing-instance");
  held.reject(new FrameError("limit"));
  await outcome;
  assert.equal(inspection.current(claim), true);
  assert.deepEqual(first.modes, ["off", "highlight", "highlight"]);
});

test("a frame that starts a clear in its own request gets no other frame a mode of the older highlight", async () => {
  const { first, inspection, second } = await shownHighlight();
  await inspection.highlightInstances([]);
  let cleared: Promise<string> | undefined;
  first.session.mounted!.highlight = async (_keys, mode) => {
    if (mode === "highlight")
      cleared = outcomeOf(inspection.highlightInstances([]));
  };
  second.modes.length = 0;
  const sessions = [first.session, second.session];
  const older = outcomeOf(
    inspection.highlightInstances(sessions.map(reference), sessions),
  );
  assert.equal(await older, "disposed");
  assert.equal(await cleared, "resolved");
  assert.deepEqual(second.modes, ["off"]);
});

test("a frame that leaves in its own request leaves no rejection without a handler", async (t) => {
  const { registry, second } = await shownHighlight();
  const unhandled: unknown[] = [];
  const hear = (error: unknown) => unhandled.push(error);
  process.on("unhandledRejection", hear);
  t.after(() => process.off("unhandledRejection", hear));
  second.session.mounted!.highlight = async () => {
    second.session.controller.abort();
    registry.remove(second.session);
    throw new FrameError("disposed");
  };
  assert.equal(await outcomeOf(second.highlight()), "missing-instance");
  await setImmediate();
  assert.deepEqual(unhandled, []);
});

test("Highlight components comes back on the frames that stay when one of them left", async () => {
  const { claim, first, inspection, registry, second } = await shownHighlight();
  inspection.release(claim);
  const workspace = inspection.claim("workspace");
  await presentWorkspaceInspection(
    {
      claim: workspace,
      registry,
      sessions: [first.session, second.session],
    },
    () => true,
    undefined,
  );
  second.answers.highlight = deferred();
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  first.session.controller.abort();
  registry.remove(first.session);
  delete first.session.mounted;
  second.answers.highlight.reject(new FrameError("limit"));
  assert.equal(await outcome, "limit");
  assert.equal(inspection.current(workspace), true);
  assert.equal(second.modes.at(-1), "pick");
});

test("a frame in another mode leaves it before a pick gives any frame its mode", async () => {
  const { first, inspection, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(
    inspection.startPick([first.session, second.session]),
  );
  await setImmediate();
  assert.deepEqual([first.modes, second.modes], [["off"], []]);
  first.answers.off.resolve();
  assert.equal(await outcome, "resolved");
  assert.deepEqual([first.modes, second.modes], [["off", "pick"], ["pick"]]);
});

test("a pick that starts while a failed pick gives the highlight back takes the claim", async () => {
  const { first, inspection, second } = await shownHighlight();
  first.answers.highlight = deferred();
  const { mounted } = second.session;
  second.session.mounted = {
    ...mounted!,
    highlight: async () => REFUSED(),
  };
  second.session.ready = Promise.resolve(second.session.mounted);
  const failed = outcomeOf(inspection.startPick([second.session]));
  await setImmediate();
  assert.equal(await settled(failed), "pending");
  second.session.mounted = mounted!;
  second.session.ready = Promise.resolve(mounted!);
  assert.equal(
    await outcomeOf(inspection.startPick([second.session])),
    "resolved",
  );
  assert.equal(await failed, "limit");
  assert.equal(second.modes.at(-1), "pick");
});

for (const answer of ["resolves", "rejects"] as const)
  test(`a request for the old tab that ${answer} late decides nothing about a highlight that comes back`, async () => {
    const { claim, first, held, inspection, outcome } = await heldReturn();
    const off = deferred<void>();
    first.answers.off = off;
    inspection.highlightModes.showBrowse(true);
    if (answer === "resolves") held.resolve();
    else held.reject(new FrameError("limit"));
    await setImmediate();
    assert.equal(await settled(outcome), "pending");
    off.resolve();
    assert.equal(await outcome, "limit");
    assert.equal(inspection.current(claim), true);
    assert.equal(first.modes.at(-1), "off");
  });

test("a highlight that waits for its frame to come back follows the frame's newest usage", async () => {
  const fixture = await shownHighlight();
  const { claim, first, inspection } = fixture;
  const { mounted } = first.session;
  const update = deferred<NonNullable<typeof mounted>>();
  first.session.ready = update.promise;
  const outcome = refusedHighlight(fixture);
  await setImmediate();
  first.session.usageRevision += 1;
  first.session.ready = Promise.resolve(mounted!);
  update.reject(new FrameError("disposed"));
  assert.equal(await outcome, "limit");
  assert.equal(inspection.current(claim), true);
  assert.equal(first.modes.at(-1), "highlight");
});
