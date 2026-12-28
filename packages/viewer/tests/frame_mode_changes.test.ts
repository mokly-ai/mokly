/**
 * The frame modes of an inspection operation: which frames it waits for, and
 * what each frame holds after the operation fails, ends, or gives way.
 */

import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";

import { FrameError } from "@mokly/frame/internal";

import { ShellFrameRegistry } from "../src/shell/frame_registry.js";
import { presentWorkspaceInspection } from "../src/shell/workspace_inspection_runtime.js";

import { adapter, deferred, settled } from "./frame_inspection_fixture.js";
import {
  REFUSED,
  frame,
  outcomeOf,
  shownHighlight,
} from "./frame_modes_fixture.js";

test("a highlight waits for the clear of the frame that it takes the highlight from, and gives its own mode after it", async () => {
  const { first, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  assert.equal(await settled(outcome), "pending");
  // No frame has its new mode while another frame still has the old one.
  assert.deepEqual(second.modes, []);
  first.answers.off.resolve();
  assert.equal(await outcome, "resolved");
  assert.deepEqual([first.modes, second.modes], [["off"], ["highlight"]]);
});

test("a rejected clear fails the highlight, and the highlight before it keeps its mode and its claim", async () => {
  const { claim, first, inspection, second } = await shownHighlight();
  first.session.mounted!.highlight = async (_keys, mode) => {
    first.modes.push(mode);
    if (mode === "off") await REFUSED();
  };
  assert.equal(await outcomeOf(second.highlight()), "limit");
  assert.deepEqual([first.modes, second.modes], [["off", "highlight"], []]);
  assert.equal(inspection.current(claim), true);
  assert.equal(inspection.getSnapshot().kept, undefined);
});

test("a refused highlight gives the frame that it cleared its highlight back", async () => {
  const { claim, first, inspection, second } = await shownHighlight();
  second.answers.highlight = deferred();
  second.answers.highlight.reject(new FrameError("limit"));
  assert.equal(await outcomeOf(second.highlight()), "limit");
  assert.deepEqual(first.modes, ["off", "highlight"]);
  assert.equal(inspection.current(claim), true);
});

test("a rejected clear fails Highlight components and an instance pick too, and the highlight stays", async () => {
  const { claim, first, inspection, registry, second } = await shownHighlight();
  const refuse = first.session.mounted!;
  refuse.highlight = async (_keys, mode) => {
    if (mode === "off") await REFUSED();
  };
  assert.equal(
    await outcomeOf(inspection.startPick([second.session])),
    "limit",
  );
  assert.equal(inspection.current(claim), true);
  const workspace = inspection.claim("workspace");
  assert.equal(
    await outcomeOf(
      presentWorkspaceInspection(
        { claim: workspace, registry, sessions: [second.session] },
        () => true,
        undefined,
      ),
    ),
    "limit",
  );
  await inspection.fail(workspace);
  assert.equal(inspection.current(claim), true);
  assert.deepEqual(second.modes, []);
});

test("the host's clear waits for the highlighted frame only, and a rejected clear keeps the highlight", async () => {
  const { claim, first, inspection, second } = await shownHighlight();
  first.answers.off = deferred();
  second.answers.off = deferred();
  const refused = outcomeOf(inspection.highlightInstances([]));
  assert.equal(await settled(refused), "pending");
  first.answers.off.reject(new FrameError("limit"));
  assert.equal(await refused, "limit");
  assert.equal(inspection.current(claim), true);
  assert.deepEqual(first.modes, ["off", "highlight"]);
  delete first.answers.off;
  assert.equal(await outcomeOf(inspection.highlightInstances([])), "resolved");
  assert.equal(inspection.getSnapshot().active, undefined);
  assert.equal(inspection.shows(claim), false);
});

for (const kind of ["highlight", "pick", "workspace"] as const)
  test(`a ${kind} waits for no hidden frame whose earlier highlight ended, and waits for it while the reader sees it`, async () => {
    for (const seen of [false, true]) {
      const { claim, first, inspection, registry, second } =
        await shownHighlight(seen);
      first.answers.off = deferred();
      inspection.release(claim);
      const run = () => {
        if (kind === "highlight") return second.highlight();
        if (kind === "pick") return inspection.startPick([second.session]);
        return presentWorkspaceInspection(
          {
            claim: inspection.claim("workspace"),
            registry,
            sessions: [second.session],
          },
          () => true,
          undefined,
        );
      };
      const outcome = outcomeOf(run());
      await setImmediate();
      const waiting = await settled(outcome);
      first.answers.off.resolve();
      await outcome;
      assert.equal(waiting, seen ? "pending" : "resolved");
      assert.equal(await outcome, "resolved");
    }
  });

test("an operation waits for the pick stop of its own frame, and for none of a hidden frame", async () => {
  const registry = new ShellFrameRegistry(adapter);
  const first = frame(registry, "first");
  const second = frame(registry, "second");
  const stops = { first: deferred<void>(), second: deferred<void>() };
  const { modes } = registry.inspection;
  for (const [name, { session }] of [
    ["first", first],
    ["second", second],
  ] as const)
    modes.stopPick(
      session,
      Object.assign(session.mounted!, {
        pickElements: () => stops[name].promise,
      }) as Parameters<typeof modes.stopPick>[1],
    );
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  assert.equal(await settled(outcome), "pending");
  // A frame can stop its pick and then reject, so the stop still counts.
  stops.second.reject(new FrameError("limit"));
  assert.equal(await outcome, "resolved");
  assert.deepEqual(second.modes, ["highlight"]);
});

test("a cancelled pick that waits for a clear leaves every frame clear and takes no mode later", async () => {
  const { claim, first, inspection, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(inspection.startPick([second.session]));
  await setImmediate();
  assert.deepEqual(first.modes, ["off"]);
  inspection.cancelPick();
  assert.equal(await outcome, "disposed");
  first.answers.off.resolve();
  await setImmediate();
  assert.equal(inspection.shows(claim), false);
  assert.deepEqual([first.modes, second.modes], [["off", "off"], ["off"]]);
});

for (const step of ["ready", "clear", "mode", "restore"] as const)
  test(`a newer highlight that replaces an older one at its ${step} step rejects the older one and brings nothing of it back`, async () => {
    const { claim, first, inspection, registry, second } =
      await shownHighlight();
    const third = frame(registry, "third");
    const held = deferred<void>();
    if (step === "ready")
      second.session.ready = held.promise.then(() => second.session.mounted!);
    if (step === "clear") first.answers.off = held;
    if (step === "mode") second.answers.highlight = held;
    if (step === "restore") {
      second.answers.highlight = deferred();
      second.answers.highlight.reject(new FrameError("limit"));
      first.answers.highlight = held;
    }
    const older = outcomeOf(second.highlight());
    await setImmediate();
    assert.equal(await settled(older), "pending");
    const newer = outcomeOf(third.highlight());
    assert.equal(
      await older,
      step === "restore" ? "limit" : "disposed",
      "the older call ends while its frame still waits",
    );
    held.resolve();
    assert.equal(await newer, "resolved");
    await setImmediate();
    assert.equal(third.modes.at(-1), "highlight");
    for (const { modes } of [first, second])
      assert.notEqual(modes.at(-1), "highlight");
    assert.equal(inspection.shows(claim), false);
  });

test("a newer highlight that fails after it replaced a pending one keeps the highlight before both", async () => {
  const { claim, first, inspection, registry, second } = await shownHighlight();
  const third = frame(registry, "third");
  second.answers.highlight = deferred();
  third.answers.highlight = deferred();
  const older = outcomeOf(second.highlight());
  await setImmediate();
  const newer = outcomeOf(third.highlight());
  await setImmediate();
  third.answers.highlight.reject(new FrameError("limit"));
  assert.deepEqual([await older, await newer], ["disposed", "limit"]);
  assert.equal(inspection.current(claim), true);
  assert.equal(first.modes.at(-1), "highlight");
  assert.equal(second.modes.at(-1), "off");
});

test("a frame that leaves during its clear ends the wait for it", async () => {
  const { first, registry, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  first.session.controller.abort();
  registry.remove(first.session);
  assert.equal(await outcome, "resolved");
  assert.deepEqual(second.modes, ["highlight"]);
});

test("a target that leaves during the change fails the highlight, and the highlight before it stays", async () => {
  const { claim, first, inspection, registry, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  second.session.controller.abort();
  registry.remove(second.session);
  first.answers.off.resolve();
  assert.equal(await outcome, "missing-instance");
  assert.equal(inspection.current(claim), true);
  assert.deepEqual(first.modes, ["off", "highlight"]);
});

test("a frame that mounts during the change stays without a mode and holds nothing up", async () => {
  const { first, registry, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  const third = frame(registry, "third");
  first.answers.off.resolve();
  assert.equal(await outcome, "resolved");
  assert.deepEqual([second.modes, third.modes], [["highlight"], []]);
});

test("a usage update during the change fails it, and the highlight comes back only while its instance exists", async () => {
  for (const gone of [false, true]) {
    const { claim, first, inspection, second } = await shownHighlight();
    first.answers.off = deferred();
    const outcome = outcomeOf(second.highlight());
    await setImmediate();
    second.session.usageRevision += 1;
    if (gone) {
      first.session.usageRevision += 1;
      first.session.usage = {
        status: "ready",
        instances: [],
        ranges: [],
        slots: [],
      };
    }
    first.answers.off.resolve();
    assert.equal(await outcome, "missing-instance");
    assert.equal(inspection.current(claim), !gone);
    assert.equal(first.modes.at(-1), gone ? "off" : "highlight");
    assert.deepEqual(second.modes, gone ? ["off"] : []);
  }
});

test("a change of tab during the change gives the frames only the mode of the new tab", async () => {
  const { first, inspection, registry, second } = await shownHighlight();
  first.answers.off = deferred();
  const outcome = outcomeOf(second.highlight());
  await setImmediate();
  registry.inspection.highlightModes.showBrowse(true);
  assert.deepEqual(second.modes, []);
  first.answers.off.resolve();
  assert.equal(await outcome, "resolved");
  assert.deepEqual(second.modes, ["off"]);
  inspection.highlightModes.showBrowse(false);
  assert.equal(second.modes.at(-1), "highlight");
});
