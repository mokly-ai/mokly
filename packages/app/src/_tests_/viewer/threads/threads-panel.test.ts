import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  act,
  cleanup,
  fireEvent,
  screen,
  within,
} from "@testing-library/react";

import { ApiError } from "../../../api/errors";
import { reviewer } from "../stage-view-fixtures";

import { base, cards, drawn, footer } from "./threads-panel-fixtures";

/*
 * The Threads panel in a DOM: its rows, its +, the row's menu with Rename and
 * Archive, and a refused change.
 */

test("the default branch leads the threads, each row opens its own address, and the row of the shown branch is current", async (t) => {
  const panel = await drawn(t, { branch: footer.branch });
  assert.deepEqual(
    panel.links().map((link) => [link.getAttribute("href"), link.title]),
    [
      [base + "/branches/main", "main"],
      [base + "/threads/k3v9x2ab", "Give the cards one height, jo/london-1234"],
      [base + "/threads/b2c3d4e5", "Rework the footer, alex/footer"],
    ],
  );
  assert.deepEqual(panel.current(), [base + "/threads/b2c3d4e5"]);
  // The time gives way to the working glyph while Claude runs a turn.
  const [, first, second] = panel.links();
  assert.ok(within(first!).getByText("5m"));
  assert.ok(within(second!).getByText("Claude is working"));
  assert.equal(within(second!).queryByText("2h"), null);
  for (const link of panel.links()) fireEvent.click(link);
  assert.deepEqual(panel.opened, [
    [base + "/branches/main", "main"],
    [base + "/threads/k3v9x2ab", "jo/london-1234"],
    [base + "/threads/b2c3d4e5", "alex/footer"],
  ]);
});

test("the + shows for a reader who can make a thread, waits with no control while a read decides, and is absent for anyone else", async (t) => {
  let pressed = 0;
  const plus = () => screen.queryByRole("button", { name: "New thread" });
  await drawn(t, {
    newThread: { kind: "shown", open: false, onOpen: () => (pressed += 1) },
  });
  fireEvent.click(plus()!);
  assert.equal(pressed, 1);
  cleanup();
  for (const kind of ["waiting", "hidden"] as const) {
    await drawn(t, { newThread: { kind } });
    assert.equal(plus(), null, kind);
    cleanup();
  }
});

test("a reviewer reads the threads and has no menu", async (t) => {
  const panel = await drawn(t, { project: reviewer });
  assert.equal(panel.links().length, 3);
  assert.equal(screen.queryAllByRole("button").length, 0);
});

test("Rename keeps the new title on Enter and on a press elsewhere, and the old one on Escape and from a blank field", async (t) => {
  const panel = await drawn(t);
  const rename = async (value: string, end: (field: HTMLElement) => void) => {
    await panel.menu(cards.title);
    await panel.choose("Rename");
    const field = panel.field();
    assert.ok(field instanceof HTMLInputElement);
    assert.equal(document.activeElement, field);
    assert.equal(field.value, cards.title);
    fireEvent.change(field, { target: { value } });
    await act(async () => end(field));
    assert.equal(panel.field(), null);
    return panel.changes.splice(0);
  };
  const enter = (field: HTMLElement) =>
    fireEvent.keyDown(field, { key: "Enter" });
  const kept = [[cards.id, { title: "One height" }]];
  assert.deepEqual(await rename(" One height ", enter), kept);
  assert.equal(document.activeElement, panel.links()[1]);
  assert.deepEqual(await rename("One height", (field) => field.blur()), kept);
  assert.deepEqual(
    await rename("One height", (field) =>
      fireEvent.keyDown(field, { key: "Escape" }),
    ),
    [],
  );
  assert.deepEqual(await rename("  ", enter), []);
});

test("Archive archives the thread of its row", async (t) => {
  const panel = await drawn(t);
  await panel.menu(footer.title);
  await panel.choose("Archive");
  assert.deepEqual(panel.changes, [[footer.id, { archived: true }]]);
});

test("a refused change says its cause over the row that it brought back", async (t) => {
  const error = new ApiError({
    code: "failed-precondition",
    reason: "thread-branch-taken",
    message: "Taken",
    requestId: "request",
    status: 409,
  });
  const panel = await drawn(t, { failures: new Map([[cards.id, error]]) });
  const alert = screen.getByRole("alert");
  assert.match(alert.textContent, /That branch belongs to another thread\./);
  assert.ok(panel.links()[1]!.closest("li")!.contains(alert));
});

test("a failed read keeps the default branch and offers Try again", async (t) => {
  const error = new ApiError({
    code: "unavailable",
    reason: "unavailable",
    message: "Busy",
    requestId: "request",
    status: 503,
  });
  const panel = await drawn(t, { state: { status: "error", error } });
  assert.equal(panel.links().length, 1);
  assert.ok(screen.getByText("Threads couldn’t load"));
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  assert.equal(panel.retries(), 1);
});
