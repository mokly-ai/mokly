import "../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, render, screen } from "@testing-library/react";

import type { CloudStatusInput } from "../../viewer/cloud-status";
import { setupSteps } from "../../viewer/setup-steps";

import { focused, loadBar, reader } from "./bar-menus";

/*
 * The bar's cloud and the status that it opens, as `viewer-chrome-cloud.md`
 * gives them: the name that says the state, the words of each state, and the
 * one open menu of the bar.
 */

const loaded = loadBar();

const running: CloudStatusInput = {
  machine: { state: "running", showing: "live" },
  canWake: true,
};
const paused: CloudStatusInput = {
  machine: { state: "paused", showing: "published", sha: "3e1f9a4" },
  canWake: true,
};

/** Press a control that the keyboard reached, as Enter does. */
function press(name: string) {
  const control = screen.getByRole("button", { name });
  act(() => control.focus());
  fireEvent.click(control);
}

/** Press the cloud, and wait until its status shows. */
async function open(name: string) {
  press(name);
  await screen.findByRole(
    "group",
    { name: "Cloud machine" },
    { timeout: 10_000 },
  );
}

/** The words of the open status, or none while it is closed. */
function words(): string | undefined {
  const status = document.querySelector(".fo-cloud-status");
  if (status === null) return undefined;
  const parts = status.querySelectorAll(
    ".fo-cloud-title, .fo-cloud-state, dt, dd, li, p",
  );
  return [...parts].map((part) => part.textContent).join(" | ");
}

test("the cloud's name and glyph say each state, and only a start has the sheen", async () => {
  const bar = await loaded;
  const starting: CloudStatusInput = {
    machine: { state: "starting", steps: setupSteps("acme/shop", "cloning") },
    canWake: true,
  };
  for (const [cloud, word, sheens] of [
    [running, "Running", 0],
    [starting, "Starting", 1],
    [paused, "Paused", 0],
  ] as const) {
    const view = render(bar({ people: [], cloud }));
    const control = screen.getByRole("button", {
      name: "Cloud machine, " + word,
    });
    assert.equal(
      control.querySelector(".fo-cloud-glyph")?.getAttribute("data-cloud"),
      cloud.machine.state,
    );
    assert.equal(control.querySelectorAll(".fo-cloud-sheen").length, sheens);
    view.unmount();
  }
});

test("a press opens the status, which takes the focus, and Escape returns it", async () => {
  const bar = await loaded;
  render(bar({ people: [], cloud: running }));
  await open("Cloud machine, Running");
  assert.equal(focused(), "group Cloud machine");
  assert.equal(
    words(),
    "Cloud machine | Running | Showing | Live screens | Pauses | After 10 min idle",
  );
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  assert.equal(words(), undefined);
  assert.equal(focused(), "button Cloud machine, Running");
});

test("a second press on the cloud closes the status", async () => {
  const bar = await loaded;
  render(bar({ people: [], cloud: running }));
  await open("Cloud machine, Running");
  press("Cloud machine, Running");
  assert.equal(words(), undefined);
});

test("the open status follows the machine, and names a message only for a reader who can send", async () => {
  const bar = await loaded;
  const view = render(bar({ people: [], cloud: running }));
  await open("Cloud machine, Running");
  view.rerender(bar({ people: [], cloud: paused }));
  const facts =
    "Cloud machine | Paused | Showing | Published screens | Commit | 3e1f9a4";
  assert.equal(words(), facts + " | Send Claude a message to start it again.");
  view.rerender(bar({ people: [], cloud: { ...paused, canWake: false } }));
  assert.equal(words(), facts);
  view.rerender(
    bar({
      people: [],
      cloud: {
        machine: {
          state: "starting",
          steps: setupSteps("acme/shop", "installing"),
        },
        canWake: true,
      },
    }),
  );
  assert.equal(
    words(),
    "Cloud machine | Starting | Cloning acme/shop, Done | Installing dependencies, Running | Starting live screens, Waiting",
  );
  assert.equal(
    document.querySelector('.fo-cloud-status [aria-current="step"]')
      ?.textContent,
    "Installing dependencies, Running",
  );
});

test("a press in a preview frame closes the bar's open menu, and the focus stays in the frame", async () => {
  const bar = await loaded;
  render(bar({ people: [], cloud: running }));
  const frame = document.createElement("iframe");
  frame.srcdoc = "<p>Preview</p>";
  document.body.append(frame);
  const enter = () =>
    act(() => {
      frame.focus();
      window.dispatchEvent(new Event("blur"));
    });
  await open("Cloud machine, Running");
  // The window also loses the focus when the reader leaves the tab.
  act(() => void window.dispatchEvent(new Event("blur")));
  assert.notEqual(words(), undefined);
  enter();
  assert.equal(words(), undefined);
  assert.equal(document.activeElement === frame, true);
  press(reader);
  await screen.findByRole("menu", { name: "Account" }, { timeout: 10_000 });
  enter();
  assert.equal(screen.queryByRole("menu", { name: "Account" }) === null, true);
  assert.equal(document.activeElement === frame, true);
  frame.remove();
});

test("the account menu opened over the status closes it", async () => {
  const bar = await loaded;
  render(bar({ people: [], cloud: running }));
  await open("Cloud machine, Running");
  press(reader);
  assert.equal(words(), undefined);
  await screen.findByRole("menu", { name: "Account" }, { timeout: 10_000 });
});
