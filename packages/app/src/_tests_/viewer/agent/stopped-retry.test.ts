import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, fireEvent, screen } from "@testing-library/react";

import { api } from "../../../api/client";
import type { ApiReason } from "../../../api/reasons";
import { registerViewerModules } from "../viewer-modules";

import { failedTurn } from "./failed-turn-fixture";
import { refused } from "./own-session";
import { branchesTab, ownSession } from "./two-branches-fixture";

/*
 * Stop while a Try again of a failed turn sends its messages, in the viewer
 * that started it and in a later one.
 */
registerViewerModules();

const [first, second] = ["Change the hero button", "Also update the footer"];

/**
 * The failed turn of the session Hero, in which a later turn runs, and a press
 * of Stop, which Mokly refuses for `stopFails`.
 */
async function drawn(t: TestContext, stopFails?: ApiReason) {
  let stops = 0;
  const stopRoute = {
    onRequest({ schemaPath }: { schemaPath: string }) {
      if (!schemaPath.endsWith("/stop")) return undefined;
      stops += 1;
      return stopFails ? refused(stopFails) : Response.json({});
    },
  };
  api.use(stopRoute);
  t.after(() => api.eject(stopRoute));
  const hero = ownSession("Hero", failedTurn("agent_failed"));
  hero.session = { ...hero.session, activity: "running" };
  const page = await branchesTab(t, {
    one: [hero],
    two: [ownSession("Other")],
  });
  return {
    page,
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

test("a refusal of the message on its way after a Stop leaves the composer at rest with nothing to send again", async (t) => {
  const { page, stop, state } = await drawn(t);
  await page.retryTurn();
  await stop();
  await page.refuse("unavailable");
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
