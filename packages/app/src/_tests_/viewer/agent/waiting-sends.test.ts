import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import { agentMessage, agentSession } from "../../data/agent-fixtures";

import {
  agentTab,
  created,
  draft,
  hour,
  sessionPlace,
} from "./old-files-fixture";
import { refused } from "./own-session";

/* A send that waits for a new upload, beside the other sends of the Agent tab. */

test("another session sends while a file uploads again, and the waiting message goes after its answer", async (t) => {
  const page = agentTab(t);
  const other = sessionPlace("other");
  await page.write(draft, "Look", "old");
  page.clocks(24 * hour);
  await page.send(draft);
  await page.write(other, "Wider");
  await page.send(other);
  await page.accept(1, "new");
  assert.deepEqual(await page.sent(), [undefined], "one message at a time");
  await page.answer(created(agentMessage(2)));
  assert.deepEqual(await page.sent(), [undefined, ["new"]]);
});

test("a refusal of another session stays while the waiting message goes, until it is cleared", async (t) => {
  const page = agentTab(t);
  const other = sessionPlace("other");
  const refusal = () => {
    const { send, sentKey } = page.tab.current;
    return [send.error?.reason, send.error && sentKey];
  };
  await page.write(draft, "Look", "old");
  page.clocks(24 * hour);
  await page.send(draft);
  await page.write(other, "Wider");
  await page.send(other);
  await page.accept(1, "new");
  await page.answer(refused("unavailable"));
  assert.deepEqual(await page.sent(), [undefined, ["new"]]);
  assert.deepEqual(refusal(), ["unavailable", "other"]);
  await page.answer(created(agentSession({ id: "new" })));
  assert.equal(page.tab.current.text(draft), "");
  assert.deepEqual(refusal(), ["unavailable", "other"]);
  act(() => page.tab.current.send.clearError());
  assert.deepEqual(refusal(), [undefined, undefined]);
});

for (const way of ["a branch change", "Remove"])
  test(`${way} stops for good a message that waits for the send of another session`, async (t) => {
    const page = agentTab(t);
    const other = sessionPlace("other");
    await page.write(draft, "Look", "old");
    page.clocks(24 * hour);
    await page.send(draft);
    await page.write(other, "Wider");
    await page.send(other);
    await page.accept(1, "new");
    if (way === "Remove") await page.remove(draft, "context");
    else {
      await page.showBranch("jo/two");
      await page.showBranch("jo/one");
    }
    await page.answer(created(agentMessage(2)));
    assert.equal(page.requests.length, 1);
    assert.equal(page.tab.current.send.pending, false);
  });

test("the log's Try again sends nothing while the session's own message waits for its file", async (t) => {
  const page = agentTab(t);
  const session = agentSession({ id: "own" });
  const place = { kind: "session", session } as const;
  await page.write(place, "Look", "old");
  page.clocks(24 * hour);
  await page.send(place);
  await act(async () => page.tab.current.sendAgain(session, [{ body: "x" }]));
  assert.equal(page.requests.length, 0);
  await page.accept(1, "new");
  assert.deepEqual(await page.sent(), [["new"]]);
});
