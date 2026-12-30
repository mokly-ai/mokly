/**
 * A value that a host callback throws while the host's `select` runs: a value
 * of `onSelectionChange` comes back from `select` unchanged, and a value of
 * `onPickEnd` leaves the selection its own result.
 */
import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { ViewerSelection } from "../src/host/types.js";

import { flush } from "./data_fakes.js";
import { elementHost } from "./frame_element_host_fixture.js";
import { throwAtPickEnd, uncaughtValues } from "./pick_end_throw_fixture.js";

type Host = Awaited<ReturnType<typeof elementHost>>;

/** The value that `select` throws, if it throws. */
async function select(host: Host, selection: Partial<ViewerSelection>) {
  let thrown: unknown;
  await act(async () => {
    try {
      host.handle().select(selection);
    } catch (error) {
      thrown = error;
    }
    await flush();
  });
  return thrown;
}

const shownScreen = (host: Host) =>
  host.rendered.container
    .querySelector("[data-workspace-frame]")
    ?.getAttribute("data-workspace-frame");

test("select gives back a value that onSelectionChange throws, and reports no viewer error", async (t) => {
  const value = new Error("The host failed.");
  let fails = false;
  const host = await elementHost(t, {
    onSelectionChange: () => {
      if (fails) throw value;
    },
  });
  fails = true;
  const thrown = await select(host, { screenPath: null });
  assert.equal(thrown, value);
  assert.deepEqual(host.errors, []);
  // The viewer keeps the selection that it told the host.
  assert.equal(shownScreen(host), undefined);
});

test("select keeps its selection and tells the host of it when the pick that it ends throws at its end", async (t) => {
  const selections: ViewerSelection[] = [];
  const host = await elementHost(t, {
    onSelectionChange: (selection) => selections.push(selection),
  });
  const uncaught = uncaughtValues(t);
  await act(() => host.handle().startPick());
  selections.length = 0;
  const value = throwAtPickEnd(host.picks);
  const thrown = await select(host, { screenPath: null });
  assert.equal(thrown, undefined);
  assert.deepEqual(
    selections.map(({ screenPath }) => screenPath),
    [null],
  );
  assert.deepEqual([...host.picks], ["start", { reason: "navigation" }]);
  assert.deepEqual(host.errors, []);
  assert.deepEqual(uncaught, [value]);
});
