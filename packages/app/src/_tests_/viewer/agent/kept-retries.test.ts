import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { AgentAttachment } from "../../../data/agent-attachments";
import type { AgentSessionEvent } from "../../../data/agent-sessions";
import { agentMessage } from "../../data/agent-fixtures";
import { signedIn } from "../../session/signed-in-doubles";
import { registerViewerModules } from "../viewer-modules";

import { failedTurn } from "./failed-turn-fixture";
import { branchesTab, ownSession } from "./two-branches-fixture";

/*
 * The messages that a retry of a failed turn has still to send, after the
 * reader left the branch and came back: in the same viewer, or to a new one
 * after a press on another thread.
 */
registerViewerModules();

const [first, second] = ["Change the hero button", "Also update the footer"];

/** The failed turn of the session Hero, beside a session of another branch. */
function branches(
  change = (events: AgentSessionEvent[]): AgentSessionEvent[] => events,
) {
  const hero = ownSession("Hero", change(failedTurn("agent_failed")));
  return { one: [hero], two: [ownSession("Other")], hero };
}

type Page = Awaited<ReturnType<typeof branchesTab>>;

async function drawn(t: TestContext, change?: Parameters<typeof branches>[0]) {
  const { one, two, hero } = branches(change);
  const page = await branchesTab(t, { one, two });
  /** The session's log gets a message of the reader from another window. */
  const elsewhere = (body: string, attachments: AgentAttachment[] = []) => {
    const sequence = hero.events.length + 1;
    const event = { ...agentMessage(sequence), body, attachments };
    hero.events.push(event);
    hero.session = { ...hero.session, lastSequence: sequence };
  };
  return { page, hero, elsewhere };
}

const file: AgentAttachment = {
  attachmentId: "page",
  name: "page.html",
  mediaType: "text/plain; charset=utf-8",
  sizeBytes: 184_000,
};

/** What the composer says and what went so far. */
const state = (page: Page) => ({ send: page.shown().send, sent: page.sent });

for (const [way, leave] of [
  ["another thread", (page: Page) => page.openThreads("two")],
  ["another branch in the same viewer", (page: Page) => page.go("two")],
] as const) {
  const back = (page: Page) =>
    way === "another thread" ? page.openThreads("one") : page.go("one");

  test(`a message that Mokly refuses behind ${way} waits for Try again after the return, which sends it alone`, async (t) => {
    const { page } = await drawn(t);
    await page.retryTurn();
    await leave(page);
    await page.take();
    await page.refuse("unavailable");
    assert.equal(page.shown().send, "Send", "the other branch");
    await back(page);
    assert.deepEqual(state(page), { send: "Try again", sent: [first, second] });
    await page.send();
    await page.take();
    assert.deepEqual(state(page), {
      send: "Send",
      sent: [first, second, second],
    });
    await leave(page);
    await back(page);
    assert.equal(page.shown().send, "Send");
  });

  test(`a message that Mokly refused before the reader opened ${way} still waits for Try again after the return`, async (t) => {
    const { page } = await drawn(t);
    await page.retryTurn();
    await page.take();
    await page.refuse("unavailable");
    await leave(page);
    await back(page);
    assert.deepEqual(state(page), { send: "Try again", sent: [first, second] });
  });

  test(`no Try again waits after ${way} for a message that Mokly refuses each time`, async (t) => {
    const { page } = await drawn(t);
    await page.retryTurn();
    await leave(page);
    await page.take();
    await page.refuse("permission-denied");
    await back(page);
    assert.equal(page.shown().send, "Send");
  });
}

test("a second press of the log's Try again sends nothing while the first retry still runs behind another thread", async (t) => {
  const { page } = await drawn(t);
  await page.retryTurn();
  await page.openThreads("two", "one");
  await page.retryTurn();
  assert.deepEqual(state(page), { send: "Send", sent: [first] });
  await page.take();
  await page.retryTurn();
  await page.take();
  assert.deepEqual(state(page), { send: "Send", sent: [first, second] });
  assert.equal(page.waits(), 0);
});

test("a press of the composer sends the reader's own text, and no kept message again, while its Try again still runs behind another thread", async (t) => {
  const { page } = await drawn(t);
  await page.retryTurn();
  await page.take();
  await page.refuse("unavailable");
  await page.send();
  assert.deepEqual(page.sent, [first, second, second]);
  await page.openThreads("two", "one");
  await page.send();
  assert.deepEqual(state(page), {
    send: "Send",
    sent: [first, second, second],
  });
  await page.write("Wider");
  await page.send();
  assert.deepEqual(page.sent, [first, second, second, "Wider"]);
  await page.refuse("unavailable");
  await page.take();
  assert.deepEqual(page.shown(), {
    tabs: ["Hero"],
    current: "Hero",
    text: "",
    send: "Try again",
  });
});

test("a kept message that the reader sent from another window is not offered again", async (t) => {
  const { page, elsewhere } = await drawn(t);
  await page.retryTurn();
  await page.take();
  await page.refuse("unavailable");
  await page.openThreads("two");
  elsewhere("Wider");
  await page.openThreads("one");
  assert.equal(page.shown().send, "Try again", "another message went");
  elsewhere(second);
  await page.read();
  assert.equal(page.shown().send, "Send");
});

test("a kept message that went from another window while the retry still ran is not offered again", async (t) => {
  const { page, elsewhere } = await drawn(t);
  await page.retryTurn();
  await page.openThreads("two");
  elsewhere(second);
  await page.take();
  await page.refuse("unavailable");
  await page.openThreads("one");
  assert.equal(page.shown().send, "Send");
});

test("a kept message that Mokly took, but whose answer was lost, is not offered again", async (t) => {
  const { page } = await drawn(t);
  await page.retryTurn();
  await page.openThreads("two");
  page.does();
  await page.refuse("unavailable");
  await page.openThreads("one");
  assert.equal(page.shown().send, "Try again");
  await page.send();
  assert.deepEqual(page.sent, [first, second]);
});

/** The failed turn with the same text in both messages. */
const sameText = (events: AgentSessionEvent[]) =>
  events.map((event) =>
    event.kind === "message" ? { ...event, body: first } : event,
  );

test("the second of two messages with the same text waits for Try again after the first one went", async (t) => {
  const { page, hero } = await drawn(t, sameText);
  await page.retryTurn();
  await page.openThreads("two");
  await page.take();
  await page.refuse("unavailable");
  await page.openThreads("one");
  assert.equal(hero.events.length, 5);
  assert.deepEqual(state(page), { send: "Try again", sent: [first, first] });
});

test("one message that went from another window takes one of two kept messages with the same text", async (t) => {
  const { page, elsewhere } = await drawn(t, sameText);
  await page.retryTurn();
  await page.refuse("unavailable");
  elsewhere(first);
  await page.openThreads("two", "one");
  await page.send();
  await page.take();
  assert.deepEqual(state(page), { send: "Send", sent: [first, first] });
});

test("a kept message still waits after the same text went from another window with other files", async (t) => {
  const { page, elsewhere } = await drawn(t);
  await page.retryTurn();
  await page.take();
  await page.refuse("unavailable");
  elsewhere(second, [file]);
  await page.openThreads("two", "one");
  assert.equal(page.shown().send, "Try again");
});

test("no kept message is offered until the log is read, which says what went", async (t) => {
  const { page, elsewhere } = await drawn(t);
  await page.retryTurn();
  await page.refuse("unavailable");
  elsewhere(first);
  page.failLog(true);
  await page.openThreads("two", "one");
  await page.send();
  assert.deepEqual(state(page), { send: "Send", sent: [first] });
  await page.write("Wider");
  await page.send();
  await page.take();
  assert.deepEqual(state(page), { send: "Send", sent: [first, "Wider"] });
  page.failLog(false);
  await page.read();
  await page.send();
  assert.deepEqual(page.sent, [first, "Wider", second]);
});

test("the log's Try again sends the messages again after a retry whose messages all went behind another thread", async (t) => {
  const { page } = await drawn(t);
  await page.retryTurn();
  await page.openThreads("two");
  await page.take();
  await page.take();
  await page.openThreads("one");
  await page.retryTurn();
  assert.deepEqual(page.sent, [first, second, first]);
});

test("a message that Mokly refuses after the browser's Back mounted the app again waits for Try again", async (t) => {
  const { page } = await drawn(t);
  await page.retryTurn();
  await page.openThreads("two");
  await page.goBack();
  await page.retryTurn();
  await page.take();
  await page.refuse("unavailable");
  assert.deepEqual(state(page), { send: "Try again", sent: [first, second] });
  await page.goBack();
  assert.equal(page.shown().send, "Try again");
});

for (const [who, readers] of [
  ["signs out and in again", [undefined, signedIn.user.id]],
  ["gives the tab to another reader", ["another reader"]],
  [
    "gives the tab to another reader and gets it back",
    ["another reader", signedIn.user.id],
  ],
] as const)
  test(`no message waits for Try again after the reader ${who}, also when Mokly refuses it later`, async (t) => {
    const { page } = await drawn(t);
    await page.retryTurn();
    await page.take();
    await page.refuse("unavailable");
    await page.send();
    await page.openThreads("two");
    await page.signIn(...readers);
    await page.openThreads("one");
    assert.equal(page.shown().send, "Send");
    await page.refuse("unavailable");
    await page.openThreads("two", "one");
    assert.equal(page.shown().send, "Send");
  });

test("a kept message goes with its session, and another session of the branch does not offer it", async (t) => {
  const { one, two } = branches();
  const page = await branchesTab(t, { one, two });
  await page.retryTurn();
  await page.take();
  await page.refuse("unavailable");
  await page.openThreads("two");
  one.splice(0, 1, ownSession("Cards"));
  await page.openThreads("one");
  const { tabs, send } = page.shown();
  assert.deepEqual([tabs, send], [["Cards"], "Send"]);
});
