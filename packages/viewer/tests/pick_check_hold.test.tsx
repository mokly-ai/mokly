/**
 * A host pick and a marker while a switch waits for the deployment check of
 * an embedded viewer that loaded its index from a URL. The old page's
 * session ends at the click, so a marker of the old screen is `other-view`,
 * and a pick waits for the destination's frames and starts on them.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { flush } from "./data_fakes.js";
import {
  elementHost,
  EMPTY,
  hostMount,
  INSTALLED_DEPLOYMENT,
} from "./frame_element_host_fixture.js";
import { instanceKey } from "./frame_inspection_fixture.js";

/** A mount that lists the Action instance, and records each frame mode. */
function listedMount() {
  const modes: string[] = [];
  const mounted = hostMount();
  mounted.listInstanceBoundaries = async () => [
    {
      key: instanceKey("action"),
      ranges: [{ id: "r-0", boxes: [{ x: 20, y: 30, width: 40, height: 20 }] }],
    },
  ];
  mounted.highlight = async (_keys, mode) => void modes.push(mode);
  return { modes, mounted };
}

/** A checked viewer on the home screen that switched to Empty. */
async function heldSwitch(t: Parameters<typeof elementHost>[0]) {
  const { modes, mounted } = listedMount();
  const host = await elementHost(t, { checked: true, mounted });
  assert.deepEqual(host.checks, []);
  act(() => host.handle().select({ screenPath: EMPTY, viewport: "desktop" }));
  await act(flush);
  assert.equal(host.checks.length, 1);
  return { host, modes };
}

test("a pick that starts during the deployment check of a switch starts on the destination's frames when the check passes", async (t) => {
  const { host, modes } = await heldSwitch(t);
  let outcome: "started" | "failed" | undefined;
  const pick = host
    .handle()
    .startPick()
    .then(
      () => (outcome = "started"),
      () => (outcome = "failed"),
    );
  await act(flush);
  assert.equal(outcome, undefined);
  assert.deepEqual(host.picks, []);
  assert.equal(modes.includes("pick"), false);

  await act(async () => {
    host.checks[0]!(INSTALLED_DEPLOYMENT);
    await flush();
    await pick;
  });
  assert.equal(outcome, "started");
  assert.deepEqual(host.picks, ["start"]);
  assert.equal(modes.includes("pick"), true);
  assert.deepEqual(host.errors, []);
});

for (const target of ["instance", "element"] as const)
  test(`a ${target} pick that waits for a deployment check fails when another deployment replaces the catalogue`, async (t) => {
    const { host } = await heldSwitch(t);
    let outcome: "started" | "failed" | undefined;
    const pick = host
      .handle()
      .startPick(target)
      .then(
        () => (outcome = "started"),
        () => (outcome = "failed"),
      );
    await act(async () => {
      host.checks[0]!("1".repeat(64));
      await flush();
      await pick;
    });
    assert.equal(outcome, "failed");
    assert.deepEqual(host.picks, []);
  });

test("a marker of the old screen is other-view while the switch waits for the deployment check", async (t) => {
  const { modes, mounted } = listedMount();
  mounted.listElementBoundaries = async (elements) =>
    elements.map((element) => ({
      element,
      boxes: [{ x: 20, y: 30, width: 40, height: 20 }],
    }));
  const host = await elementHost(t, { checked: true, mounted });
  host.update([{ id: "part", element: host.element, content: <span /> }]);
  await act(flush);
  assert.equal(host.markerStates.at(-1)?.[0]?.status, "visible");
  void modes;

  act(() => host.handle().select({ screenPath: EMPTY, viewport: "desktop" }));
  await act(flush);
  assert.equal(host.checks.length, 1);
  assert.deepEqual(host.markerStates.at(-1)?.[0], {
    id: "part",
    status: "unavailable",
    cause: "other-view",
  });
});
