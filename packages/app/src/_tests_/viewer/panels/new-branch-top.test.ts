import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { createElement } from "react";

import { assertSameElement } from "../../../../../../tests/helpers/dom_assertions";
import { ApiError } from "../../../api/errors";
import type { Resource } from "../../../data/use-resource";
import type { StartRow } from "../../../viewer/panels/start-from";

/*
 * The New branch dialog's top row and its Start from list in a DOM, as the
 * drawings `agent/new-branch/reading` and its variants `search` and
 * `failed` draw them: while the dialog reads, the row is the waiting region,
 * named once for screen readers; while a search reads, one placeholder row
 * stands under the live search; and after a failed read, the cause leads the
 * list as an alert over Try again, the list's one row. Expo Router resolves
 * to the press doubles.
 */
const pressDoubles = new URL("../../press-doubles.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return { url: pressDoubles, shortCircuit: true };
    return next(specifier, context);
  },
});

const project = "Private project";

/** What the dialog's reads say to its top row. */
interface Reads {
  start: string | undefined;
  rows: Resource<readonly StartRow[]>;
  query?: string;
}

const failed: Resource<never> = {
  status: "error",
  error: new ApiError({
    code: "unavailable",
    reason: "unavailable",
    message: "Busy",
    requestId: "req_start_branches",
    status: 503,
  }),
};

const listed: Resource<readonly StartRow[]> = {
  status: "ready",
  value: [
    { name: "main", detail: "Default" },
    { name: "feature/cards", detail: "40m" },
  ],
};

/** Draw the top row, and note the retries and the picks of the list. */
async function drawTop(first: Reads) {
  const { NewBranchTop } =
    await import("../../../viewer/panels/new-branch-top");
  const asked = { retries: 0, picks: [] as string[] };
  const element = (reads: Reads) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(NewBranchTop, {
        project,
        start: reads.start,
        rows: reads.rows,
        onPick: (name: string) => asked.picks.push(name),
        query: reads.query ?? "",
        onQuery: () => undefined,
        onRetry: () => {
          asked.retries += 1;
        },
      }),
    });
  const drawn = render(element(first));
  return {
    asked,
    redraw: (reads: Reads) => drawn.rerender(element(reads)),
  };
}

/** The waiting regions on the page. */
function regions(): Element[] {
  return [...document.querySelectorAll('[aria-busy="true"]')];
}

/**
 * Whether the page's one waiting region holds the top row: nodes are
 * compared by identity, because a failed comparison of two nodes formats the
 * whole window of happy-dom.
 */
function rowWaits(): boolean {
  const [region, ...more] = regions();
  const row = screen.getByText(project).parentElement;
  return (
    more.length === 0 && region !== undefined && region === row?.parentElement
  );
}

/** The names that the page gives screen readers of its reads. */
function statuses(): (string | null)[] {
  return screen.queryAllByRole("status").map((status) => status.textContent);
}

/** Press the branch control and wait for the Start from list. */
async function openList(control: string): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: control }));
  return screen.findByRole(
    "listbox",
    { name: "Start from" },
    { timeout: 10_000 },
  );
}

// Catches a row that names its read twice or not at all, a wait that leaves
// the branch control's placeholder outside the waiting region, a row that
// waits after its read answered, and a branch control drawn before a read
// names the branch.
test("while the dialog reads, its top row is the waiting region, which names the read once for screen readers until the start branch is known", async () => {
  const { redraw } = await drawTop({
    start: undefined,
    rows: { status: "loading" },
  });
  assert.ok(rowWaits(), "the row is not the one waiting region");
  assert.deepEqual(statuses(), ["Reading the branches…"]);
  assert.equal(screen.queryAllByRole("button").length, 0);
  redraw({ start: "main", rows: listed });
  assert.equal(regions().length, 0);
  assert.deepEqual(statuses(), []);
  screen.getByRole("button", { name: "Start from main" });
});

// Catches a search pulled into the wait, which would drop its text and its
// focus, rows of an earlier answer kept while the search reads, a read named
// as a row of the list, and a read named twice.
test("while a search of the Start from list reads, one placeholder row stands under the live search, named for screen readers only", async () => {
  const { redraw } = await drawTop({
    start: "main",
    rows: listed,
  });
  const list = await openList("Start from main");
  const search = screen.getByRole("combobox", { name: "Search branches" });
  redraw({
    start: "main",
    rows: { status: "loading" },
    query: "sydney",
  });
  assert.ok(
    screen.getByRole("combobox", { name: "Search branches" }) === search,
    "the search mounted again",
  );
  assert.equal((search as HTMLInputElement).value, "sydney");
  assert.equal(within(list).queryAllByRole("option").length, 0);
  const [region, ...more] = regions();
  assert.ok(region, "no waiting region under the search");
  assert.equal(more.length, 0);
  assert.equal(region.contains(search), false);
  assert.deepEqual(statuses(), ["Reading the branches…"]);
  assert.equal(region.textContent, "Reading the branches…");
});

// Catches a cause that only a row of the list says, which a screen reader on
// the search never hears, a Try again checked as a chosen branch, a search
// that does not name it as its active row, and a Details disclosure in a
// list of options.
test("after the Start from list's read failed, its cause leads the list as an alert, and Try again is its one row, active for Enter in the search", async () => {
  const { asked } = await drawTop({
    start: undefined,
    rows: failed,
  });
  const list = await openList("Start from");
  const cause = screen.getByRole("alert");
  assert.equal(cause.textContent, "The branches couldn’t load");
  const options = within(list).getAllByRole("option");
  assert.deepEqual(
    options.map((option) => option.textContent),
    ["Try again"],
  );
  const [retry] = options;
  assert.ok(retry);
  assert.ok(
    cause.compareDocumentPosition(retry) & Node.DOCUMENT_POSITION_FOLLOWING,
    "the cause stands under Try again",
  );
  assert.equal(retry.getAttribute("aria-selected"), "false");
  const search = screen.getByRole("combobox", { name: "Search branches" });
  assert.equal(search.getAttribute("aria-activedescendant"), retry.id);
  assert.equal(document.querySelectorAll("details").length, 0);
  fireEvent.keyDown(search, { key: "Enter" });
  assert.equal(asked.retries, 1);
});

// Catches a branch control that turns into its placeholder while the list's
// retry reads, which takes the list's anchor and the control that Escape
// gives the focus back to, and a row that names the list's read a second
// time.
test("while the list's retry reads, the branch control keeps Start from and only the list names the read", async () => {
  const { redraw } = await drawTop({
    start: undefined,
    rows: failed,
  });
  await openList("Start from");
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Search branches" }), {
    key: "Enter",
  });
  redraw({ start: undefined, rows: { status: "loading" } });
  screen.getByRole("button", { name: "Start from" });
  assert.deepEqual(statuses(), ["Reading the branches…"]);
  assert.equal(regions().length, 1);
  assert.equal(
    regions()[0]?.contains(screen.getByText(project)),
    false,
    "the top row waits",
  );
});

// Catches a branch control that turns into its placeholder while a typed
// search reads after a failed read, which takes the list's anchor and the
// control that Escape gives the focus back to, and a row that names the
// search's read a second time.
test("while a search reads after a failed read, the branch control stays, only the list names the read, and Escape gives the control the focus", async () => {
  const { redraw } = await drawTop({
    start: undefined,
    rows: failed,
  });
  const control = screen.getByRole("button", { name: "Start from" });
  await openList("Start from");
  redraw({ start: undefined, rows: { status: "loading" }, query: "a" });
  assert.deepEqual(statuses(), ["Reading the branches…"]);
  assert.ok(
    screen.queryByRole("button", { name: "Start from" }) === control,
    "the control is another element",
  );
  fireEvent.keyDown(screen.getByRole("combobox", { name: "Search branches" }), {
    key: "Escape",
  });
  assertSameElement(screen.queryByRole("listbox"), null);
  assert.ok(document.activeElement === control, "the focus left the control");
});

// Catches a press that moves the focus out of the search: the browser moves
// it at `mousedown`, unless that event's default is canceled. The press in
// the search itself keeps its default, which places the caret.
test("a press on the Start from list's cause, its padding, its Try again or its placeholder row leaves the focus in the search, and Try again takes it back from its row", async () => {
  const { asked, redraw } = await drawTop({
    start: undefined,
    rows: failed,
  });
  const list = await openList("Start from");
  const search = screen.getByRole("combobox", { name: "Search branches" });
  const retry = within(list).getByRole("option", { name: "Try again" });
  const keepsFocus = (part: Element) => !fireEvent.mouseDown(part);
  assert.deepEqual(
    {
      cause: keepsFocus(screen.getByRole("alert")),
      padding: keepsFocus(screen.getByTestId("start-from-list")),
      retry: keepsFocus(retry),
      search: keepsFocus(search),
    },
    { cause: true, padding: true, retry: true, search: false },
  );
  // Assistive technology can move the focus onto the row before it presses.
  retry.focus();
  fireEvent.click(retry);
  assert.equal(asked.retries, 1);
  assert.ok(
    document.activeElement === search,
    "the focus is not in the search",
  );
  redraw({ start: undefined, rows: { status: "loading" } });
  const [region] = regions();
  assert.ok(region);
  assert.equal(keepsFocus(region), true, "the placeholder row");
});

// Catches a list that keeps the row of the pointer's last hover for its next
// opening, whose Enter then picks another branch than the control names.
test("a Start from list that opens again starts on the picked branch, not on the row that the pointer left", async () => {
  const { asked } = await drawTop({ start: "feature/cards", rows: listed });
  const list = await openList("Start from feature/cards");
  const search = () =>
    screen.getByRole("combobox", { name: "Search branches" });
  const row = within(list).getByRole("option", { name: /^main/ });
  fireEvent.pointerEnter(row, { pointerType: "mouse" });
  assert.equal(search().getAttribute("aria-activedescendant"), row.id);
  fireEvent.keyDown(search(), { key: "Escape" });
  await openList("Start from feature/cards");
  fireEvent.keyDown(search(), { key: "Enter" });
  assert.deepEqual(asked.picks, ["feature/cards"]);
});
