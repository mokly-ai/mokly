import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { FootPlace } from "../../../viewer/agent/state";
import { useAgentTab } from "../../../viewer/agent/use-agent-tab";
import {
  agentMessage,
  agentSession,
  agentStart,
} from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";
import { heldUploads } from "../../data/upload-double";

import { noContext } from "./context-fixture";
import { bodies, heldApi, refused } from "./own-session";

/*
 * A message of the Agent tab whose files were uploaded so long ago that Mokly
 * may have deleted them. The computer's clock and the page's stand still
 * until the test moves them.
 */

const hour = 60 * 60 * 1_000;
/** The time of the computer's clock when a test starts. */
const start = 1_000 * hour;
const draft = { kind: "draft" } as const;
const sessionPlace = (id: string): FootPlace => ({
  kind: "session",
  session: agentSession({ id }),
});
const created = (body: unknown) => Response.json(body, { status: 201 });

function agentTab(t: TestContext) {
  t.mock.timers.enable({ apis: ["Date"], now: start });
  let page = 0;
  t.mock.method(performance, "now", () => page);
  const uploads = heldUploads(t);
  const api = heldApi(t);
  const { result, rerender } = renderHook(
    (branchName: string) =>
      useAgentTab({
        projectId: "project",
        branchName,
        branchId: "made-branch",
        apply: () => undefined,
        onStarted: () => undefined,
        onSpent: () => undefined,
        context: noContext,
      }),
    { initialProps: "jo/one", wrapper: ConfiguredPage },
  );
  const settle = (work: () => unknown) =>
    act(async () => {
      await work();
      await setImmediate();
    });
  return {
    tab: result,
    uploads,
    requests: api.requests,
    /** Set how far the computer's clock and the page's moved since the start. */
    clocks(computer: number, open = computer) {
      t.mock.timers.setTime(start + computer);
      page = open;
    },
    /** Write the place's message, with a file that uploads under its name. */
    async write(place: FootPlace, text: string, ...names: string[]) {
      act(() => result.current.setText(place, text));
      for (const name of names) {
        await settle(() =>
          result.current.files(place).add([new File([name], name)]),
        );
        await settle(() => uploads.at(-1)?.accept(name));
      }
    },
    /** Press Send as often as `presses` says, before the tab draws again. */
    send: (place: FootPlace, presses = 1) =>
      settle(() => {
        for (let press = 0; press < presses; press += 1)
          result.current.sendFrom(place);
      }),
    accept: (upload: number, id: string) =>
      settle(() => uploads[upload]?.accept(id)),
    fail: (upload: number) => settle(() => uploads[upload]?.answer(503, {})),
    answer: (response: Response) => settle(() => api.answer(response)),
    /** Remove a file, or the context, whose chip calls `stop`. */
    remove: (place: FootPlace, name: string) =>
      settle(() => {
        const files = result.current.files(place);
        const file = files.files.find(({ source }) => source.name === name);
        return file ? files.remove(file.key) : files.stop();
      }),
    showBranch: (name: string) => settle(() => rerender(name)),
    /** The state of each file of the place. */
    states: (place: FootPlace) =>
      result.current.files(place).files.map(({ state }) => state.kind),
    /** The files of each message that went out. */
    sent: async () =>
      (await bodies(api.requests)).map((body) =>
        typeof body === "object" && body !== null && "attachments" in body
          ? body.attachments
          : undefined,
      ),
  };
}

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
  assert.equal(page.tab.current.send.error?.reason, "unavailable");
  page.clocks(24 * hour);
  await page.send(draft);
  assert.equal(page.tab.current.send.error, undefined);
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

test("a branch change stops a message that waits for the send of another session", async (t) => {
  const page = agentTab(t);
  const other = sessionPlace("other");
  await page.write(draft, "Look", "old");
  page.clocks(24 * hour);
  await page.send(draft);
  await page.write(other, "Wider");
  await page.send(other);
  await page.accept(1, "new");
  await page.showBranch("jo/two");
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
