/**
 * Which viewer drawings hold the Threads panel, and what it offers: a member
 * reads the threads beside every stage and adds one with the +, a reviewer
 * reads them with no +, and a reader with no member access has no panel. The
 * panel marks the thread of the shown branch, which the pill names.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { parseFragment } from "parse5";

import { sydneyThread, threadCopy } from "../fixtures/threads";

import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
} from "./design-site-test-helpers";
import { destination, drawnPage, only } from "./drawn-page";
import type { DrawnPage } from "./drawn-page";

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/** The Threads panels of the whole document: the rail stands before `main`. */
function panels(html: string): string[] {
  return html.match(/<section class="fo-threads[ "]/g) ?? [];
}

/** Whether a document draws the + of the Threads panel. */
function adds(html: string): boolean {
  return html.includes('aria-label="' + threadCopy.add + '"');
}

/**
 * Each drawing's panel: with the +, without it, or none. Cal is a member and
 * Sam a reviewer. No panel stands while the project's read runs, and none
 * for a visitor of a public project.
 */
const drawings = [
  ["app/viewer/branch", "add"],
  ["app/viewer/branch/live/starting", "add"],
  ["app/viewer/branch/version", "add"],
  ["app/viewer/branch/build", "add"],
  ["app/viewer/pull-request", "add"],
  ["app/viewer/pull-request/live/starting", "add"],
  ["app/viewer/threads", "add"],
  ["app/viewer/threads/reader", "read"],
  ["app/viewer/branch/agent/no-github", "read"],
  ["app/viewer/branch/agent/reviewer", "read"],
  ["app/viewer/loading/project", "none"],
  ["app/viewer/branch/signed-out", "none"],
] as const;

// Catches a member's stage with no way to the threads, and a + for a reader
// who can add no thread.
test("a member adds a thread beside every stage, a reviewer reads them, and a visitor has no Threads panel", () => {
  for (const [path, has] of drawings) {
    const { html } = drawnPage(path);
    assert.equal(panels(html).length, has === "none" ? 0 : 1, path);
    assert.equal(adds(html), has === "add", path);
  }
});

/** The pills of a drawing. */
function pills(page: DrawnPage): string[] {
  return byClass(page.main, "fo-canvas-pill").map(
    (pill) => attribute(pill, "title") ?? "",
  );
}

// Catches a panel whose current row and a pill that name two threads.
test("the current row is the thread of the shown branch, which leads the pill's name", () => {
  for (const viewport of viewports) {
    const { html } = drawnPage("app/viewer/branch", viewport);
    const page = { html, main: parseFragment(html) };
    const rows = elements(page.main, (element) =>
      (attribute(element, "class") ?? "").split(" ").includes("fo-thread-row"),
    );
    const current = rows.filter((row) => attribute(row, "aria-current"));
    assert.deepEqual(
      current.map((row) => [
        label(only(row, "fo-thread-name")),
        label(only(row, "fo-thread-time")),
      ]),
      [[sydneyThread.title, sydneyThread.time]],
    );
    assert.equal(destination(rows[0]), "app/viewer/threads/empty", viewport);
    const named = pills(page);
    assert.ok(named.length > 0, viewport);
    for (const name of named)
      assert.ok(
        name.startsWith(sydneyThread.title + ", " + sydneyThread.branch + ", "),
        viewport + " " + name,
      );
  }
});
