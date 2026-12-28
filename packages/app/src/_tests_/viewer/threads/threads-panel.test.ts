import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { createElement, useState } from "react";

import { ApiError } from "../../../api/errors";
import type { Project } from "../../../api/types";
import type { ThreadChange } from "../../../data/threads";
import type {
  ProjectThreads,
  ThreadControl,
} from "../../../viewer/threads/scope";
import type { NewThreadPlace } from "../../../viewer/threads/threads-panel";
import { thread } from "../../data/thread-fixtures";
import { building, reviewer } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

/*
 * The Threads panel in a DOM: its rows, its +, the row's menu with Rename and
 * Archive, a refused change, and the slider over the package's catalogue.
 */
registerViewerModules();
// A pointer viewport, which React Native for Web reads from the document.
for (const [side, size] of [
  ["clientWidth", 1280],
  ["clientHeight", 900],
] as const)
  Object.defineProperty(document.documentElement, side, { value: size });
window.dispatchEvent(new Event("resize"));

const base = "/workspace/private-project";
const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const cards = thread({ activityAt: ago(5) });
const footer = thread({
  id: "thread-2",
  shortId: "b2c3d4e5",
  title: "Rework the footer",
  branch: "alex/footer",
  createdById: "alex",
  createdByName: "Alex",
  activityAt: ago(120),
  working: true,
});

interface Case {
  state?: ProjectThreads["state"];
  failures?: ProjectThreads["failures"];
  project?: Project;
  branch?: string;
  newThread?: NewThreadPlace;
  source?: "package" | "fallback";
}

/** Draw the panel, and record what its rows open and change. */
async function drawn(t: TestContext, shown: Case = {}) {
  const { ThreadsPanel } =
    await import("../../../viewer/threads/threads-panel");
  const { ViewerSlotSourceBoundary } =
    await import("../../../viewer/slot-source");
  const opened: [string, string][] = [];
  const changes: [string, ThreadChange][] = [];
  let retries = 0;
  function Panel() {
    const [control, setControl] = useState<ThreadControl>();
    return createElement(ThreadsPanel, {
      input: {
        project: shown.project ?? building,
        threads: {
          state: shown.state ?? { status: "ready", value: [cards, footer] },
          failures: shown.failures ?? new Map(),
          refresh: () => (retries += 1),
          put: () => undefined,
          change: (id, change) => changes.push([id, change]),
          control,
          setControl,
        },
        onOpen: (href, branch) => opened.push([href, branch]),
        defaultBranch: "main",
        branch: shown.branch,
        newThread: shown.newThread ?? { kind: "hidden" },
      },
    });
  }
  render(
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(ViewerSlotSourceBoundary, {
        source: shown.source ?? "fallback",
        children: createElement(Panel),
      }),
    }),
  );
  await act(async () => undefined);
  t.after(() => localStorage.clear());
  const links = () => screen.getAllByRole("link");
  return {
    opened,
    changes,
    retries: () => retries,
    links,
    current: () =>
      links()
        .filter((link) => link.getAttribute("aria-current") === "page")
        .map((link) => link.getAttribute("href")),
    async menu(title: string) {
      await act(async () =>
        fireEvent.click(
          screen.getByRole("button", { name: `More for ${title}` }),
        ),
      );
    },
    async choose(label: string) {
      const row = await screen.findByRole("menuitem", { name: label });
      await act(async () => fireEvent.click(row));
    },
    field: () => screen.queryByRole("textbox", { name: "Thread title" }),
  };
}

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

test("the slider stands only over the package's catalogue, moves by key, keeps its height on this device, and a double-click gives it back", async (t) => {
  await drawn(t);
  assert.equal(screen.queryByRole("separator"), null);
  cleanup();
  t.mock.getter(HTMLElement.prototype, "offsetHeight", () => 300);
  await drawn(t, { source: "package" });
  const slider = screen.getByRole("separator", { name: "Resize threads" });
  const panel = screen.getByTestId("threads-panel");
  assert.equal(panel.style.maxHeight, "");
  fireEvent.keyDown(slider, { key: "ArrowDown" });
  const whole = 900 - 64;
  const share = Number(localStorage.getItem("mokly.threads-share"));
  assert.equal(Math.round(share * whole), 316);
  assert.equal(panel.style.maxHeight, "none");
  assert.equal(
    slider.getAttribute("aria-valuenow"),
    String(Math.round((316 / whole) * 100)),
  );
  fireEvent.doubleClick(slider);
  assert.equal(localStorage.getItem("mokly.threads-share"), null);
  assert.equal(panel.style.maxHeight, "");
});

test("a panel with fewer than three rows says its drawn height, moves by the step, and keeps no height at its bound", async (t) => {
  // The head and the default branch alone, as the stylesheet draws them.
  const [head, rows] = [44, 43];
  t.mock.getter(
    HTMLElement.prototype,
    "offsetHeight",
    function (this: HTMLElement) {
      return this.tagName === "UL" ? rows : head + rows;
    },
  );
  t.mock.getter(Element.prototype, "scrollHeight", () => rows);
  await drawn(t, { source: "package", state: { status: "ready", value: [] } });
  const slider = screen.getByRole("separator", { name: "Resize threads" });
  const whole = 900 - 64;
  const share = String(Math.round(((head + rows) / whole) * 100));
  assert.equal(slider.getAttribute("aria-valuemin"), share);
  assert.equal(slider.getAttribute("aria-valuenow"), share);
  for (const key of ["ArrowUp", "Home"]) {
    fireEvent.keyDown(slider, { key });
    assert.equal(localStorage.getItem("mokly.threads-share"), null, key);
  }
  fireEvent.keyDown(slider, { key: "ArrowDown" });
  const kept = Number(localStorage.getItem("mokly.threads-share"));
  assert.equal(Math.round(kept * whole), head + rows + 16);
});
