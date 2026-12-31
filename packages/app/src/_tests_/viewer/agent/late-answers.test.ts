import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import {
  agentMessage,
  agentSession,
  agentStart,
} from "../../data/agent-fixtures";
import { registerViewerModules } from "../viewer-modules";

import { failedTurn } from "./failed-turn-fixture";
import { agentTab, created, draft, sessionPlace } from "./old-files-fixture";
import { branchesTab, ownSession } from "./two-branches-fixture";

/*
 * What the Agent tab shows when Mokly answers a send after the reader left
 * the branch and came back to it.
 */
registerViewerModules();

/** A draft's message goes, and the reader leaves the branch and comes back. */
async function draftAndReturn(t: TestContext) {
  const page = await branchesTab(t, {
    one: [ownSession("Footer"), ownSession("Hero")],
    two: [ownSession("Other")],
  });
  await page.openDraft();
  await page.write("Cards");
  await page.send();
  assert.equal(page.waits(), 1);
  await page.go("two", "one");
  return page;
}

for (const [choice, choose, tabs, current] of [
  ["a session", "Hero", ["Hero", "Footer", "Cards"], "Hero"],
  ["a new draft", "+", ["Hero", "Footer", "Cards", "Untitled"], "Untitled"],
  ["no tab", undefined, ["Hero", "Footer", "Cards"], "Cards"],
] as const)
  test(`a draft that Mokly takes after a return to the branch shows ${current} to a reader who then chose ${choice}`, async (t) => {
    const page = await draftAndReturn(t);
    if (choose === "+") await page.openDraft();
    else if (choose) await page.choose(choose);
    await page.take();
    const shown = page.shown();
    assert.deepEqual([shown.tabs, shown.current], [tabs, current]);
    assert.equal(shown.send, "Send");
    assert.deepEqual(page.sent, ["Cards"]);
  });

test("a reader who chose no tab after the return stays on their own new session when another one starts", async (t) => {
  const page = await draftAndReturn(t);
  await page.take();
  page.add("one", ownSession("Later"));
  await page.read();
  const { tabs, current } = page.shown();
  assert.deepEqual(tabs, ["Hero", "Footer", "Cards", "Later"]);
  assert.equal(current, "Cards");
});

test("a draft that Mokly takes after a return shows its session also when a first session started before it", async (t) => {
  const page = await branchesTab(t, { one: [], two: [ownSession("Other")] });
  await page.write("First");
  await page.send();
  await page.take();
  await page.openDraft();
  await page.write("Second");
  await page.send();
  await page.go("two", "one");
  assert.equal(page.shown().current, "First");
  await page.take();
  const { tabs, current } = page.shown();
  assert.deepEqual([tabs, current], [["First", "Second"], "Second"]);
});

test("a draft that the reader chose after a return stays when every other session is hidden", async (t) => {
  const own = ownSession("Hero");
  own.session = { ...own.session, hidden: true };
  const page = await branchesTab(t, {
    one: [own],
    two: [ownSession("Other")],
  });
  await page.write("Cards");
  await page.send();
  await page.go("two", "one");
  assert.deepEqual(page.shown().tabs, ["Untitled"]);
  await page.choose("Untitled");
  await page.take();
  const { tabs, current } = page.shown();
  assert.deepEqual([tabs, current], [["Cards", "Untitled"], "Untitled"]);
});

for (const [visit, moves, current] of [
  ["a return", ["two", "one"], "Untitled"],
  ["the send, with no move", [], "Cards"],
] as const)
  test(`a start on a branch without sessions shows ${current} to a reader who opened a draft there after ${visit}`, async (t) => {
    const page = await branchesTab(t, { one: [], two: [ownSession("Other")] });
    await page.write("Cards");
    await page.send();
    await page.go(...moves);
    // A read finds the new session before the answer to its start comes.
    page.does();
    await page.read();
    assert.equal(page.shown().current, "Cards");
    await page.openDraft();
    await page.take();
    const shown = page.shown();
    assert.deepEqual(
      [shown.tabs, shown.current],
      [["Cards", "Untitled"], current],
    );
  });

test("a retry whose second message Mokly refuses after a return offers that message alone again", async (t) => {
  const page = await branchesTab(t, {
    one: [ownSession("Hero", failedTurn("agent_failed"))],
    two: [ownSession("Other")],
  });
  await page.retryTurn();
  await page.go("two", "one");
  await page.take();
  await page.refuse("unavailable");
  assert.equal(page.shown().send, "Try again");
  await page.send();
  await page.take();
  assert.equal(page.shown().send, "Send");
  assert.deepEqual(page.sent, [
    "Change the hero button",
    "Also update the footer",
    "Also update the footer",
  ]);
});

const branchDraft = { kind: "branch-draft", branch: "jo/one" } as const;
for (const [name, place, answer] of [
  ["a session", sessionPlace("own"), () => agentMessage(2)],
  ["a draft", draft, () => agentSession()],
  ["a branch without sessions", branchDraft, () => agentStart()],
] as const)
  test(`the answer to an earlier message of ${name} leaves the text and the file that the place got after a return`, async (t) => {
    const page = agentTab(t);
    await page.write(place, "Before", "old");
    await page.send(place);
    await page.showBranch("jo/two");
    await page.showBranch("jo/one");
    assert.equal(page.tab.current.text(place), "");
    await page.write(place, "After", "new");
    await page.answer(created(answer()));
    assert.equal(page.tab.current.text(place), "After");
    assert.deepEqual(page.states(place), ["ready"]);
    assert.equal(page.requests.length, 1);
  });
