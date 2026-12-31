import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";

import { act } from "@testing-library/react";

import type { FootPlace } from "../../../viewer/agent/state";
import {
  agentMessage,
  agentSession,
  agentStart,
} from "../../data/agent-fixtures";

import {
  agentTab,
  created,
  draft,
  hour,
  sessionPlace,
} from "./old-files-fixture";
import { bodies, refused } from "./own-session";

/* What a send of the Agent tab does with an upload that Mokly may have deleted. */

for (const [name, place, answer] of [
  ["a message to a session", sessionPlace("own"), created(agentMessage(2))],
  ["a session from the draft tab", draft, created(agentSession({ id: "new" }))],
  [
    "a start on a branch",
    { kind: "branch-draft", branch: "jo/topic" },
    created(agentStart()),
  ],
] as const satisfies [string, FootPlace, Response][])
  test(`${name} uploads its day-old file again and then goes once, with the files in their order`, async (t) => {
    const page = agentTab(t);
    await page.write(place, "Look", "old");
    page.clocks(24 * hour);
    await page.write(place, "Look", "fresh");
    await page.send(place, 2);
    await page.send(place);
    assert.equal(page.uploads.length, 3, "only the old file uploads again");
    assert.equal(await page.uploads[2]?.body.text(), "old");
    assert.deepEqual(await page.sent(), [], "the message waits for the upload");
    await page.accept(2, "new");
    assert.deepEqual(await page.sent(), [["new", "fresh"]]);
    await page.answer(answer);
    assert.equal(page.tab.current.text(place), "");
    assert.deepEqual(page.states(place), []);
  });

test("an upload counts as old from 23 hours on either clock, and after the computer's clock went back behind it", async (t) => {
  const page = agentTab(t);
  for (const [computer, open, uploads] of [
    [23 * hour - 1, 23 * hour - 1, 0],
    [23 * hour, 0, 1],
    [20 * hour, 23 * hour, 1],
    [-1, 0, 1],
  ] as const) {
    page.clocks(0);
    const place = sessionPlace(`${computer}/${open}`);
    await page.write(place, "Look", "a.log");
    const before = page.uploads.length;
    page.clocks(computer, open);
    await page.send(place);
    assert.equal(page.uploads.length - before, uploads, `${computer}/${open}`);
    if (uploads > 0) await page.accept(before, "new");
    await page.answer(created(agentMessage(2)));
  }
  assert.deepEqual(await page.sent(), [["a.log"], ["new"], ["new"], ["new"]]);
});

test("Try again after a day sends a refused message once, with a new upload", async (t) => {
  const page = agentTab(t);
  await page.write(draft, "Look", "old");
  await page.send(draft);
  await page.answer(refused("unavailable"));
  assert.equal(page.tab.current.refusals["draft"]?.reason, "unavailable");
  page.clocks(24 * hour);
  await page.send(draft);
  assert.equal(page.tab.current.refusals["draft"], undefined);
  await page.accept(1, "new");
  await page.answer(created(agentSession({ id: "new" })));
  assert.deepEqual(await page.sent(), [["old"], ["new"]]);
  assert.equal(page.tab.current.text(draft), "");
});

test("a new upload that fails stops the send with the file's own failure, and the next send goes once it uploaded", async (t) => {
  const page = agentTab(t);
  await page.write(draft, "Look", "one", "two");
  page.clocks(24 * hour);
  await page.send(draft);
  await page.fail(2);
  await page.accept(3, "new two");
  assert.deepEqual(page.states(draft), ["failed", "ready"]);
  const files = page.tab.current.files(draft);
  assert.deepEqual([files.renewing, files.held], [false, true]);
  assert.equal(page.tab.current.text(draft), "Look");
  await act(async () => files.retry(files.files[0]?.key ?? ""));
  await page.accept(4, "new one");
  assert.deepEqual(await page.sent(), [], "a stopped send stays stopped");
  await page.send(draft);
  assert.deepEqual(await page.sent(), [["new one", "new two"]]);
});

test("a new upload that fails before the old one expired sends the old one", async (t) => {
  const page = agentTab(t);
  await page.write(draft, "Look", "old");
  page.clocks(24 * hour - 1);
  await page.send(draft);
  await page.fail(1);
  assert.deepEqual(await page.sent(), [["old"]]);
});

test("a removal during the new upload stops the send, also of a file that is not old and of the context", async (t) => {
  for (const name of ["old", "fresh", "context"]) {
    const page = agentTab(t);
    await page.write(draft, "Look", "old");
    page.clocks(24 * hour);
    await page.write(draft, "Look", "fresh");
    await page.send(draft);
    await page.remove(draft, name);
    assert.equal(page.tab.current.files(draft).renewing, false, name);
    assert.equal(page.uploads[2]?.aborted, name === "old", name);
    await page.accept(2, "new");
    assert.deepEqual(await page.sent(), [], name);
    assert.equal(page.tab.current.text(draft), "Look", name);
    t.mock.timers.reset();
    t.mock.restoreAll();
  }
});

test("another branch stops the new upload and its send, and the tab can send there", async (t) => {
  const page = agentTab(t);
  await page.write(draft, "Look", "old");
  page.clocks(24 * hour);
  await page.send(draft);
  await page.showBranch("jo/two");
  assert.equal(page.uploads[1]?.aborted, true);
  await page.write(draft, "Elsewhere");
  await page.send(draft);
  assert.deepEqual(
    (await bodies(page.requests)).map((body) => body),
    [{ message: "Elsewhere", model: "opus", effort: "high" }],
  );
});
