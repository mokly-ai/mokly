/**
 * The New thread box that the + of the Threads panel opens over the viewer.
 * Each of its drawings holds the title and the first message that it names,
 * and each control leads to the drawing that it opens: the clip to the
 * drawing of the files that it picked, the start branch to its list or back,
 * Create thread to the started thread, with or without a turn, and on a
 * phone the sheet's Close back to the threads. The attachments are checked
 * in `agent-attach.test.ts`.
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { parseFragment } from "parse5";

import { agentCopy } from "../fixtures/agent-copy";
import { pricingPrompt, pricingThread, threadCopy } from "../fixtures/threads";

import { rightPanel } from "./agent-tab-page";
import type { Viewport } from "./catalogue-paths";
import {
  attribute,
  byClass,
  elements,
  label,
  textContent,
} from "./design-site-test-helpers";
import { destination, drawnPage, only } from "./drawn-page";

const threads = "app/viewer/threads";
const box = threads + "/new";

const start = threadCopy.box.start("main");
const clip = agentCopy.composer.attach;
const create = threadCopy.box.create;

const viewports = ["desktop", "mobile"] as const satisfies Viewport[];

/**
 * Each drawing of the box at rest: its title, its message, where the start
 * branch leads and where Create thread leads, or nowhere while both fields
 * are blank. Paused messages leave a title alone to create.
 */
const drawings = [
  [box, pricingThread.title, pricingPrompt, "/start-from", "/starting"],
  [box + "/title", pricingThread.title, "", "/start-from", "/started"],
  [box + "/message", "", pricingPrompt, "/start-from", "/starting"],
  [box + "/start-from", pricingThread.title, pricingPrompt, "", "/starting"],
  [box + "/blank", "", "", "/start-from", undefined],
  [box + "/paused", pricingThread.title, "", "/start-from", "/started"],
] as const;

/** Each link of the box, as its name and the drawing it leads to. */
function links(id: string, viewport: Viewport): [string, string][] {
  const surface = only(drawnPage(id, viewport).main, "fo-new-thread");
  return elements(
    surface,
    (element) => element.tagName === "a" && destination(element) !== undefined,
  ).map((link) => {
    const name = attribute(link, "aria-label") ?? label(link);
    return [
      name === threadCopy.box.createShort ? create : name,
      destination(link) ?? "",
    ];
  });
}

// Catches a drawing that types a text that its description does not name.
test("each drawing of the New thread box holds its title and its message", () => {
  for (const viewport of viewports)
    for (const [id, title, message] of drawings) {
      const surface = only(drawnPage(id, viewport).main, "fo-new-thread");
      const where = viewport + " " + id;
      assert.deepEqual(
        elements(
          surface,
          (element) =>
            element.tagName === "input" &&
            attribute(element, "aria-label") === threadCopy.field,
        ).map((field) => attribute(field, "value") ?? ""),
        [title],
        where,
      );
      assert.deepEqual(
        elements(surface, (element) => element.tagName === "textarea").map(
          (field) => textContent(field).trim(),
        ),
        [message],
        where,
      );
    }
});

// Catches a title alone that starts a turn, and a blank box that creates.
test("each control of the New thread box leads to the drawing that it opens", () => {
  for (const viewport of viewports)
    for (const [id, , , list, created] of drawings)
      assert.deepEqual(
        links(id, viewport),
        [
          ...(viewport === "mobile" ? [[threadCopy.box.close, threads]] : []),
          [clip, box + "/attachments"],
          [start, box + list],
          ...(created === undefined ? [] : [[create, threads + created]]),
        ],
        viewport + " " + id,
      );
});

test("a thread with a message shows it as Claude's first message, and a thread with a title alone shows none", () => {
  for (const viewport of viewports)
    for (const [name, prompts] of [
      ["/starting", ["You: " + pricingPrompt]],
      ["/started", []],
    ] as const)
      assert.deepEqual(
        byClass(
          drawnPage(threads + name, viewport).main,
          "mbk-agent-prompt",
        ).map(textContent),
        prompts,
        viewport + name,
      );
});

// Catches a retry that can only fail again: the start branch is gone.
test("a refused branch offers Try again, and a start branch that is gone keeps Create thread", () => {
  for (const viewport of viewports)
    for (const [name, cause, retry] of [
      ["/failed", threadCopy.box.failed, true],
      ["/failed/no-start-branch", threadCopy.box.startGone, false],
    ] as const) {
      const surface = only(
        drawnPage(box + name, viewport).main,
        "fo-new-thread",
      );
      const text = textContent(surface);
      const where = viewport + name;
      assert.ok(text.includes(cause), where);
      assert.equal(text.includes(threadCopy.retry), retry, where);
    }
});

// Catches a phone that opens a new thread on the list, where its first
// message is out of sight, and a row that says that Claude works too early.
test("a thread with a message opens the Agent tab on a phone, and its row shows a time until the turn runs", () => {
  const { html, main } = drawnPage(threads + "/starting");
  const rows = elements(
    parseFragment(html),
    (element) =>
      (attribute(element, "class") ?? "")
        .split(" ")
        .includes("fo-thread-row") &&
      attribute(element, "aria-current") !== undefined,
  );
  assert.deepEqual(
    rows.map((row) => label(only(row, "fo-thread-time"))),
    [pricingThread.time],
  );
  assert.equal(byClass(main, "mbk-agent-prompt").length, 1);
  const phone = (name: string) => {
    const page = drawnPage(threads + name, "mobile").html;
    const agent = rightPanel(parseFragment(page), threads + name);
    return {
      list: page.includes('data-drawer="open"'),
      agent: attribute(agent, "data-sheet-open") !== undefined,
    };
  };
  assert.deepEqual(phone(""), { list: true, agent: false });
  assert.deepEqual(phone("/starting"), { list: false, agent: true });
});
