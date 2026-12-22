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

/**
 * The path that Config path holds: the Custom path field's text while Custom
 * path is chosen, else the path that the select holds.
 */
export function configPath(view: View) {
  const custom = view.queryByLabelText("Custom path");
  if (custom === null)
    return view.getByRole("button", { name: "Config path" }).textContent;
  assert.ok(custom instanceof HTMLInputElement);
  return custom.value;
}

/**
 * Choose `choice`, a found path or Custom path, in the Config path select,
 * and give the choices that its open list showed, in its order.
 */
export async function chooseConfig(view: View, choice: string) {
  await act(async () =>
    fireEvent.click(view.getByRole("button", { name: "Config path" })),
  );
  // The list mounts after the close of an earlier opening ends.
  const rows = await view.findAllByRole("option");
  const row = rows.find((option) => option.textContent === choice);
  assert.ok(row, choice);
  const choices = rows.map((option) => option.textContent);
  await act(async () => fireEvent.click(row));
  return choices;
}

/** Type `text` in the Custom path field, choosing Custom path first. */
export async function typeCustomPath(view: View, text: string) {
  if (view.queryByLabelText("Custom path") === null)
    await chooseConfig(view, "Custom path");
  await act(async () =>
    fireEvent.change(view.getByLabelText("Custom path"), {
      target: { value: text },
    }),
  );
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
