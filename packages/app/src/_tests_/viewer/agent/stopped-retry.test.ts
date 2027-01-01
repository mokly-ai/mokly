import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { screen } from "@testing-library/react";

import type { ApiReason } from "../../../api/reasons";
import { registerViewerModules } from "../viewer-modules";

import { failedTurn } from "./failed-turn-fixture";
import { drawnStop, first, second } from "./stopped-retry-fixture";
import { ownSession } from "./two-branches-fixture";
import type { branchesTab } from "./two-branches-fixture";

/*
 * Stop while a Try again of a failed turn sends its messages, in the viewer
 * that started it, in a later one and in another window.
 */
registerViewerModules();

for (const [where, around, stopFails] of [
  ["in the viewer that started it", []],
  ["after the reader left the thread and came back", ["two", "one"]],
  ["also when Mokly refuses the Stop", [], "unavailable"],
] as const satisfies readonly [string, string[], ApiReason?][])
  test(`a Stop ends a running Try again after the message on its way ${where}, and the log's Try again then sends all messages`, async (t) => {
    const { page, stop, state } = await drawnStop(t, stopFails);
    await page.retryTurn();
    await page.openThreads(...around);
    await stop();
    await page.retryTurn();
    assert.deepEqual(page.sent, [first], "while the message is on its way");
    await page.take();
    assert.deepEqual(state(), { send: "Send", sent: [first], stops: 1 });
    await page.openThreads("two", "one");
    assert.equal(page.shown().send, "Send", "after another return");
    await page.retryTurn();
    await page.take();
    await page.take();
    assert.deepEqual(page.sent, [first, first, second]);
  });

test("a Stop ends its session's Try again before Mokly answers it, and leaves the Try again of another session running", async (t) => {
  const [third, fourth] = ["Move the logo", "Change its colour"];
  const turn = failedTurn("agent_failed").map((event) =>
    event.kind === "message"
      ? { ...event, body: event.messageId === "m1" ? third : fourth }
      : event,
  );
  const other = ownSession("Other", turn);
  const { page, stop } = await drawnStop(t, "no answer", other);
  await page.retryTurn();
  await page.openThreads("two", "one");
  await page.choose("Other");
  await page.retryTurn();
  await page.openThreads("two", "one");
  await stop();
  await page.take();
  await page.take();
  assert.deepEqual(page.sent, [first, third, fourth]);
});

for (const reason of ["unavailable", "agent-sandbox-limit"] as const)
  test(`a refusal of the message on its way for ${reason} after a Stop shows at the composer, whose Send keeps its name`, async (t) => {
    const { page, stop, state } = await drawnStop(t);
    await page.retryTurn();
    await stop();
    const before = screen.getAllByRole("alert").length;
    await page.refuse(reason);
    assert.equal(screen.getAllByRole("alert").length, before + 1);
    assert.deepEqual(state(), { send: "Send", sent: [first], stops: 1 });
  });

test("a message that no login can run still shows the no-login notice after a Stop", async (t) => {
  const { page, stop, state } = await drawnStop(t);
  await page.retryTurn();
  await stop();
  await page.refuse("agent-login-required");
  assert.deepEqual(state(), { send: undefined, sent: [first], stops: 1 });
});

test("the messages that a refusal kept still wait for Try again after a Stop", async (t) => {
  const { page, stop, state } = await drawnStop(t);
  await page.retryTurn();
  await page.take();
  await page.refuse("unavailable");
  await stop();
  await page.send();
  assert.deepEqual(state().sent, [first, second, second]);
});

for (const [where, around] of [
  ["in the viewer that started it", []],
  ["after the reader left the thread and came back", ["two", "one"]],
] as const)
  test(`a Stop in another window ends a running Try again once the log shows it ${where}, and the log's Try again then sends all messages`, async (t) => {
    const { page, stopElsewhere, state } = await drawnStop(t);
    stopElsewhere();
    await page.read();
    await page.retryTurn();
    page.does();
    stopElsewhere();
    await page.openThreads(...around);
    await page.read();
    await page.take();
    assert.deepEqual(state(), { send: "Send", sent: [first], stops: 0 });
    await page.retryTurn();
    await page.take();
    await page.take();
    assert.deepEqual(page.sent, [first, first, second]);
  });

test("no message waits for Try again when Mokly refuses it after a Stop in another window", async (t) => {
  const { page, stopElsewhere, state } = await drawnStop(t);
  await page.retryTurn();
  await page.take();
  stopElsewhere();
  await page.read();
  await page.refuse("unavailable");
  assert.deepEqual(state(), { send: "Send", sent: [first, second], stops: 0 });
});

test("a Stop in another window ends a running Try again also when a later viewer reads only the start of the log", async (t) => {
  const { page, stopElsewhere, cutLog } = await drawnStop(t);
  stopElsewhere();
  const cut = cutLog();
  await page.retryTurn();
  page.does();
  stopElsewhere();
  await page.read();
  cut();
  await page.openThreads("two", "one");
  await page.take();
  assert.deepEqual(page.sent, [first]);
});

test("a Stop in another window before the first message that Mokly takes from a Try again does not end it, also when the log shows it later", async (t) => {
  const { page, stopElsewhere } = await drawnStop(t);
  await page.retryTurn();
  stopElsewhere();
  await page.read();
  await page.take();
  assert.deepEqual(page.sent, [first, second]);
});

test("a Stop in another window before the first message of a Try again does not end it, also when the log shows it later", async (t) => {
  const { page, stopElsewhere, state } = await drawnStop(t);
  stopElsewhere();
  await page.retryTurn();
  await page.read();
  await page.refuse("unavailable");
  assert.deepEqual(state(), { send: "Try again", sent: [first], stops: 0 });
  await page.send();
  await page.take();
  assert.deepEqual(page.sent, [first, first, second]);
});

test("a Stop in another window ends a Try again also when Mokly took its second message after the Stop", async (t) => {
  const again = ["m1", "m2", "m1"];
  const other = ownSession("Other", failedTurn("agent_failed", again));
  const { page, stopElsewhere } = await drawnStop(t, undefined, other);
  await page.choose("Other");
  await page.retryTurn();
  await page.take();
  stopElsewhere(other);
  page.does();
  await page.read();
  await page.take();
  assert.deepEqual(page.sent, [first, second]);
});

for (const [what, leave] of [
  ["whose viewer is gone", (page) => page.openThreads("two")],
  [
    "whose log a later viewer has not read",
    (page) => {
      page.failLog(true);
      return page.openThreads("two", "one");
    },
  ],
] as const satisfies readonly [
  string,
  (page: Awaited<ReturnType<typeof branchesTab>>) => Promise<void>,
][])
  test(`a Try again ${what} goes on after a Stop in another window until a read of the log shows it`, async (t) => {
    const { page, stopElsewhere, state } = await drawnStop(t);
    await page.retryTurn();
    await leave(page);
    page.does();
    stopElsewhere();
    await page.take();
    assert.deepEqual(page.sent, [first, second]);
    page.failLog(false);
    await page.openThreads("one");
    await page.refuse("unavailable");
    assert.equal(state().send, "Send");
  });
