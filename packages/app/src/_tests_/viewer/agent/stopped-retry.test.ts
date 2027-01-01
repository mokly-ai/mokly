import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen } from "@testing-library/react";
import type { Middleware } from "openapi-fetch";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import { registerViewerModules } from "../viewer-modules";

import { failedTurn, reader } from "./failed-turn-fixture";
import { refused } from "./own-session";
import { branchesTab, ownSession } from "./two-branches-fixture";

/*
 * Stop while a Try again of a failed turn sends its messages, in the viewer
 * that started it, in a later one and in another window.
 */
registerViewerModules();

const [first, second] = ["Change the hero button", "Also update the footer"];

/**
 * The failed turn of the session Hero, in which a later turn runs, and a press
 * of Stop, which Mokly refuses for `stopFails` or never answers. `others` are
 * older sessions of the same branch.
 */
async function drawn(
  t: TestContext,
  stopFails?: ApiReason | "no answer",
  ...others: ReturnType<typeof ownSession>[]
) {
  const hero = ownSession("Hero", failedTurn("agent_failed"));
  hero.session = { ...hero.session, activity: "running" };
  let [stops, cut] = [0, Infinity];
  const routes: Middleware = {
    onRequest({ schemaPath, params }) {
      if (schemaPath.endsWith("/events") && cut < Infinity)
        return Number(params.query?.["after"] ?? 0) >= cut
          ? refused("unavailable")
          : Response.json({
              items: hero.events.slice(0, cut),
              nextCursor: String(cut),
            });
      if (!schemaPath.endsWith("/stop")) return undefined;
      stops += 1;
      if (stopFails === "no answer") return new Promise<Response>(() => {});
      return stopFails ? refused(stopFails) : Response.json({});
    },
  };
  api.use(routes);
  t.after(() => api.eject(routes));
  const page = await branchesTab(t, {
    one: [hero, ...others],
    two: [ownSession("Away")],
  });
  return {
    page,
    /** A Stop in another window, which the next read of the log finds. */
    stopElsewhere: ({ events } = hero) => {
      events.push({
        kind: "stop",
        sequence: events.length + 1,
        createdAt: "2026-12-09T12:01:00Z",
        actor: reader,
      });
    },
    /** A call of the answer ends each later read of the log at this length, and its next page fails. */
    cutLog:
      (length = hero.events.length) =>
      () => {
        cut = length;
      },
    stop: () =>
      act(async () => {
        fireEvent.click(screen.getByRole("button", { name: "Stop" }));
        await setImmediate();
      }),
    state: () => ({ send: page.shown().send, sent: page.sent, stops }),
  };
}

for (const [where, around, stopFails] of [
  ["in the viewer that started it", []],
  ["after the reader left the thread and came back", ["two", "one"]],
  ["also when Mokly refuses the Stop", [], "unavailable"],
] as const satisfies readonly [string, string[], ApiReason?][])
  test(`a Stop ends a running Try again after the message on its way ${where}, and the log's Try again then sends all messages`, async (t) => {
    const { page, stop, state } = await drawn(t, stopFails);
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
  const { page, stop } = await drawn(t, "no answer", other);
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
    const { page, stop, state } = await drawn(t);
    await page.retryTurn();
    await stop();
    const before = screen.getAllByRole("alert").length;
    await page.refuse(reason);
    assert.equal(screen.getAllByRole("alert").length, before + 1);
    assert.deepEqual(state(), { send: "Send", sent: [first], stops: 1 });
  });

test("a message that no login can run still shows the no-login notice after a Stop", async (t) => {
  const { page, stop, state } = await drawn(t);
  await page.retryTurn();
  await stop();
  await page.refuse("agent-login-required");
  assert.deepEqual(state(), { send: undefined, sent: [first], stops: 1 });
});

test("the messages that a refusal kept still wait for Try again after a Stop", async (t) => {
  const { page, stop, state } = await drawn(t);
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
    const { page, stopElsewhere, state } = await drawn(t);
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
  const { page, stopElsewhere, state } = await drawn(t);
  await page.retryTurn();
  await page.take();
  stopElsewhere();
  await page.read();
  await page.refuse("unavailable");
  assert.deepEqual(state(), { send: "Send", sent: [first, second], stops: 0 });
});

test("a Stop in another window ends a running Try again also when a later viewer reads only the start of the log", async (t) => {
  const { page, stopElsewhere, cutLog } = await drawn(t);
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

test("no message waits for Try again when a Stop in another window came after a message whose answer was lost", async (t) => {
  const { page, stopElsewhere, state } = await drawn(t);
  await page.retryTurn();
  page.does();
  stopElsewhere();
  await page.refuse("unavailable");
  await page.read();
  assert.deepEqual(state(), { send: "Send", sent: [first], stops: 0 });
});

test("the messages after one whose answer was lost still wait for Try again after a later Stop in another window, also when a read got only the start of the log", async (t) => {
  const { page, stopElsewhere, cutLog } = await drawn(t);
  await page.retryTurn();
  page.does();
  cutLog()();
  await page.refuse("unavailable");
  await page.read();
  cutLog(Infinity)();
  stopElsewhere();
  await page.read();
  await page.send();
  assert.deepEqual(page.sent, [first, second]);
});

test("a Stop in another window between two lost answers to the same message leaves the rest for Try again", async (t) => {
  const { page, stopElsewhere, state } = await drawn(t);
  await page.retryTurn();
  page.does();
  stopElsewhere();
  await page.refuse("unavailable");
  await page.send();
  page.does();
  await page.refuse("unavailable");
  await page.read();
  assert.equal(state().send, "Try again");
});

test("a Stop in another window before the first message that Mokly takes from a Try again does not end it, also when the log shows it later", async (t) => {
  const { page, stopElsewhere } = await drawn(t);
  await page.retryTurn();
  stopElsewhere();
  await page.read();
  await page.take();
  assert.deepEqual(page.sent, [first, second]);
});

test("a Stop in another window before the first message of a Try again does not end it, also when the log shows it later", async (t) => {
  const { page, stopElsewhere, state } = await drawn(t);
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
  const { page, stopElsewhere } = await drawn(t, undefined, other);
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
    const { page, stopElsewhere, state } = await drawn(t);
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
