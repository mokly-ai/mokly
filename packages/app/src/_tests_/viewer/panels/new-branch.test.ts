import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import { heldUploads } from "../../data/upload-double";
import { reduceMotion } from "../agent/own-session";

import { answering, create, drawDialog, write } from "./new-branch-fixtures";

/*
 * The New branch dialog: what holds Create, how Enter presses it, and how a
 * refused start ends.
 */

test("Create is disabled while the message field is blank, empty or only white space, also after the start-branch read ends and while it reads Try again", async (t) => {
  reduceMotion(t);
  const starts = answering(t);
  await drawDialog();
  // The read has ended: the top row names `main`.
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );

  const blank = { label: "Create", disabled: true };
  assert.deepEqual(create(), blank, "empty");
  write(" \n\t ");
  assert.deepEqual(create(), blank, "only white space");
  write("Give the cards one height");
  assert.deepEqual(create(), { label: "Create", disabled: false }, "words");

  // A refused start keeps the message, and Create reads Try again, which
  // sends the field's message, so a blank field disables it too.
  await act(async () => {
    fireEvent.click(screen.getByTestId("new-branch-create"));
  });
  await waitFor(() => assert.equal(create().label, "Try again"), {
    timeout: 10_000,
  });
  assert.equal(starts.length, 1);
  // The start names no branch: the API makes the name from the message.
  assert.deepEqual(await starts[0]?.json(), {
    startBranch: "main",
    message: "Give the cards one height",
    model: "opus",
    effort: "high",
  });
  write("   ");
  assert.deepEqual(create(), { label: "Try again", disabled: true });
  write("");
  assert.deepEqual(create(), { label: "Try again", disabled: true });
});

test("Create waits for the upload of an attached file, then gives its ID with the first message", async (t) => {
  reduceMotion(t);
  const starts = answering(t);
  const uploads = heldUploads(t);
  await drawDialog();
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );
  write("Match this");
  await act(async () => {
    fireEvent.change(screen.getByTestId("new-branch-files"), {
      target: { files: [new File(["hi"], "a.log")] },
    });
  });
  assert.equal(create().disabled, true);
  await act(async () => uploads[0]?.accept("a"));
  assert.equal(create().disabled, false);
  await act(async () => {
    fireEvent.click(screen.getByTestId("new-branch-create"));
  });
  await waitFor(() => assert.equal(starts.length, 1));
  assert.deepEqual(await starts[0]?.json(), {
    startBranch: "main",
    message: "Match this",
    attachments: ["a"],
    model: "opus",
    effort: "high",
  });
});

/** Press Enter in the message field. Return whether the press may start a line. */
function enter(shiftKey = false): boolean {
  return fireEvent.keyDown(
    screen.getByRole("textbox", { name: "Message Claude" }),
    { key: "Enter", shiftKey },
  );
}

test("Enter in the message field presses Create, Shift+Enter starts a line, and Enter does nothing while Create is disabled", async (t) => {
  reduceMotion(t);
  const starts = answering(t);
  await drawDialog();
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );

  assert.equal(enter(), false, "Enter starts no line in a blank field");
  write("Give the cards one height");
  assert.equal(enter(true), true, "Shift+Enter starts a line");
  assert.equal(starts.length, 0, "neither press sends");

  await act(async () => {
    assert.equal(enter(), false, "Enter starts no line");
  });
  await waitFor(() => assert.equal(create().label, "Try again"), {
    timeout: 10_000,
  });
  assert.equal(starts.length, 1, "Enter sends the message once");
});

/** The lines over the dialog's field: tone, words, and whether one has an action. */
function lines(): (string | boolean | null)[][] {
  return [...document.querySelectorAll(".mbk-agent-line")].map((line) => [
    line.getAttribute("data-tone"),
    line.textContent,
    line.querySelector("button") !== null,
  ]);
}

test("while agent messages are paused, the first message shows the quiet line, Create is off and Enter sends nothing", async (t) => {
  reduceMotion(t);
  const starts = answering(t, { paused: true });
  await drawDialog();
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );
  write("Give the cards one height");
  assert.deepEqual(lines(), [
    ["warning", "Agent messages are paused for now", false],
  ]);
  assert.deepEqual(create(), { label: "Create", disabled: true });
  await act(async () => {
    enter();
  });
  assert.equal(starts.length, 0, "Enter sends nothing");
});

test("a start refused as paused keeps the message, shows the line and reads the answer again", async (t) => {
  reduceMotion(t);
  const starts = answering(t, { reason: "agent-messages-paused" });
  await drawDialog();
  await screen.findByRole(
    "button",
    { name: "Start from main" },
    { timeout: 10_000 },
  );
  assert.deepEqual(lines(), []);
  write("Give the cards one height");
  await act(async () => {
    fireEvent.click(screen.getByTestId("new-branch-create"));
  });
  await waitFor(
    () =>
      assert.deepEqual(lines(), [
        ["warning", "Agent messages are paused for now", false],
      ]),
    { timeout: 10_000 },
  );
  assert.equal(starts.length, 1);
  assert.equal(
    (
      screen.getByRole("textbox", {
        name: "Message Claude",
      }) as HTMLTextAreaElement
    ).value,
    "Give the cards one height",
  );
  assert.equal(screen.queryAllByRole("alert").length, 0);
  await waitFor(() => assert.equal(starts.reads, 2));
});

// Catches a refused search text that reads as a failed load, whose Try again
// meets the same refusal each time, and a failed load that reads as no match.
test("a search text that the start branches route refuses matches no branch, and a search that fails offers Try again", async (t) => {
  reduceMotion(t);
  answering(t, {
    refuseSearch: (text) =>
      text.includes("\t") ? "validation-failed" : "unavailable",
  });
  await drawDialog();
  const control = { name: "Start from main" };
  fireEvent.click(
    await screen.findByRole("button", control, { timeout: 10_000 }),
  );
  const list = await screen.findByRole("listbox", { name: "Start from" });
  const search = (text: string) =>
    fireEvent.change(
      screen.getByRole("combobox", { name: "Search branches" }),
      { target: { value: text } },
    );
  search("release\t2");
  await waitFor(() => assert.equal(list.textContent, "No branches match"));
  assertSameElement(screen.queryByRole("alert"), null);
  search("release");
  await screen.findByText("The branches couldn’t load");
  assert.equal(list.textContent, "Try again");
});

// Catches a close that keeps the search, whose list then opens again without
// the picked branch, so Enter picks another one.
test("a press on the branch control that closes the Start from list clears its search", async (t) => {
  reduceMotion(t);
  answering(t);
  await drawDialog();
  const named = { name: "Start from main" };
  const control = await screen.findByRole("button", named, { timeout: 10_000 });
  const search = () =>
    screen.findByRole<HTMLInputElement>("combobox", {
      name: "Search branches",
    });
  fireEvent.click(control);
  fireEvent.change(await search(), { target: { value: "cards" } });
  fireEvent.click(control);
  assertSameElement(screen.queryByRole("listbox"), null);
  fireEvent.click(control);
  assert.equal((await search()).value, "");
});
