import assert from "node:assert/strict";
import type { TestContext } from "node:test";

import { act, fireEvent } from "@testing-library/react";

import type {
  DesktopLocalBridge,
  LocalRepositories,
} from "../../../../../desktop/src/local-bridge";
import { localBridge } from "../../local/local-fixture";

import { localPage, mountLocal } from "./local-page";
import type { SessionAnswer } from "./local-page";

/**
 * The first run's page at `/local` and what its tests read of it: the
 * heading, the buttons, the folder that a step names and the Config path.
 */
export const empty: LocalRepositories = {
  homeFolder: "/reader",
  repositories: [],
};

/**
 * `/local` in the desktop app, with the bridge's answers and the session's.
 * `entry` is the state of the page's own entry, such as the router's `{ id }`.
 */
export async function bareLocal(
  t: TestContext,
  overrides: Partial<DesktopLocalBridge>,
  session: SessionAnswer = "signed-out",
  entry: unknown = null,
) {
  localStorage.clear();
  t.after(() => localStorage.clear());
  const { bridge } = localBridge({
    repositories: async () => empty,
    ...overrides,
  });
  localPage(t, "/local", bridge, session);
  // The page's own entry, which Back returns to from the first step.
  window.history.replaceState(entry, "", "/local");
  return mountLocal(true);
}

export type View = Awaited<ReturnType<typeof bareLocal>>;

export function heading(view: View) {
  return view.queryByRole("heading", { level: 1 })?.textContent;
}

export function buttons(view: View) {
  return view
    .getAllByRole("button")
    .map((button) => button.textContent?.trim());
}

export async function press(view: View, name: string) {
  await act(async () => fireEvent.click(view.getByRole("button", { name })));
}

/** The folder that the step names, written from `~`. */
export function folder(view: View) {
  return view.getByText(/^~\//).textContent;
}

/** The path that the Config path field holds. */
export function configPath(view: View) {
  const field = view.getByLabelText("Config path");
  assert.ok(field instanceof HTMLInputElement);
  return field.value;
}

/** A folder dialog that answers each pick with the next of `reads`. */
export function dialog(
  reads: Awaited<ReturnType<DesktopLocalBridge["chooseFolder"]>>[],
) {
  let picks = 0;
  return async () => {
    const read = reads[picks];
    picks += 1;
    assert.ok(read, "the dialog opened once more than the test expects");
    return read;
  };
}
