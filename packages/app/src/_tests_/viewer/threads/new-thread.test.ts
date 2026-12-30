import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { SharedUiThemeProvider } from "@firna/ui/theme";
import { paletteUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { createElement } from "react";

import type { ApiReason } from "../../../api/reasons";
import type { CreatedThread } from "../../../data/threads";
import type { Spent, TabAccess } from "../../../viewer/agent/state";
import type { NewThreadDraft } from "../../../viewer/threads/new-thread-state";
import { agentRequests, agentStart } from "../../data/agent-fixtures";
import { ConfiguredPage } from "../../data/configured-page";
import { thread } from "../../data/thread-fixtures";
import { heldUploads } from "../../data/upload-double";
import { noContext } from "../agent/context-fixture";
import { reduceMotion, refused } from "../agent/own-session";
import { building } from "../stage-view-fixtures";
import { registerViewerModules } from "../viewer-modules";

/*
 * The New thread box in a DOM: what Create thread sends for a title, a message
 * or both, and what the box shows and still sends after a refusal.
 */
registerViewerModules();

const spent: Spent = {
  plan: "team",
  resetsAt: "2027-01-01T00:00:00Z",
  minutes: 0,
};
type CanStart = Extract<TabAccess, { kind: "can-start" }>;

/** Draw the box over the API's answers, and give what its reader does. */
async function box(
  t: TestContext,
  shown: { access?: Partial<CanStart>; kept?: NewThreadDraft },
  ...answers: Response[]
) {
  reduceMotion(t);
  const { NewThreadBox } = await import("../../../viewer/threads/new-thread");
  const requests = agentRequests(t, ...answers);
  const made: CreatedThread[] = [];
  const kept: NewThreadDraft[] = [];
  const nothing = () => undefined;
  const page = (access: Partial<CanStart> | undefined) =>
    createElement(SharedUiThemeProvider, {
      theme: paletteUiTheme("light"),
      children: createElement(
        ConfiguredPage,
        null,
        createElement(NewThreadBox, {
          project: building,
          defaultBranch: "main",
          access: {
            kind: "can-start",
            owner: true,
            signInRequired: false,
            spent: null,
            ...access,
          },
          readerId: "reader",
          kept: shown.kept,
          onClose: nothing,
          onCreated: (created) => made.push(created),
          onSpent: nothing,
          exits: {
            openBilling: (draft) => kept.push(draft),
            openAgents: (draft) => kept.push(draft),
            recheckSpent: nothing,
          },
          context: noContext,
        }),
      ),
    });
  const { rerender } = render(page(shown.access));
  await act(setImmediate);
  const field = (id: string) => screen.queryByTestId(id);
  return {
    made,
    kept,
    change: (access: Partial<CanStart>) => act(() => rerender(page(access))),
    title: () => field("new-thread-title"),
    message: () => field("new-thread-message"),
    write(id: "title" | "message", value: string) {
      const input = field("new-thread-" + id);
      assert.ok(input);
      fireEvent.change(input, { target: { value } });
    },
    refuses: () =>
      field("new-thread-create")?.getAttribute("aria-disabled") === "true",
    async create() {
      await act(async () => {
        fireEvent.click(screen.getByTestId("new-thread-create"));
        await setImmediate();
      });
    },
    /** Pick one file for the message, which uploads under its name. */
    async attach(uploads: ReturnType<typeof heldUploads>, name: string) {
      await act(async () => {
        fireEvent.change(screen.getByTestId("new-thread-files"), {
          target: { files: [new File(["x"], name)] },
        });
      });
      await act(async () => uploads.at(-1)?.accept(name));
    },
    /** The bodies that Create thread sent. */
    sent: () =>
      Promise.all(
        requests
          .filter((request) => request.method === "POST")
          .map((request): Promise<unknown> => request.clone().json()),
      ),
  };
}

const created = (over: Partial<CreatedThread> = {}) =>
  Response.json(
    { thread: thread(), branch: null, session: null, ...over },
    { status: 201 },
  );

test("the title takes the focus, and a title alone makes a thread with no message", async (t) => {
  const page = await box(t, {}, created());
  assert.equal(document.activeElement, page.title());
  assert.equal(page.refuses(), true);
  page.write("title", "  One height ");
  assert.equal(page.refuses(), false);
  await page.create();
  assert.deepEqual(await page.sent(), [{ title: "One height" }]);
  assert.deepEqual(
    page.made.map((made) => made.thread.id),
    ["thread-1"],
  );
});

test("a message alone goes with its model and effort, and the server names the thread", async (t) => {
  const page = await box(t, {}, created(agentStart()));
  page.write("message", "Give the cards one height");
  await page.create();
  assert.deepEqual(await page.sent(), [
    { message: "Give the cards one height", model: "opus", effort: "high" },
  ]);
});

test("a first message with a day-old file uploads the file again and then makes one thread", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const uploads = heldUploads(t);
  const page = await box(t, {}, created(agentStart()));
  page.write("message", "Match this");
  await page.attach(uploads, "old");
  t.mock.timers.setTime(24 * 60 * 60 * 1_000);
  await page.attach(uploads, "fresh");
  await page.create();
  await page.create();
  assert.deepEqual([uploads.length, await page.sent()], [3, []]);
  assert.ok(screen.getByRole("button", { name: "Creating…" }));
  await act(async () => {
    uploads[2]?.accept("new");
    await setImmediate();
  });
  assert.deepEqual(await page.sent(), [
    {
      message: "Match this",
      attachments: ["new", "fresh"],
      model: "opus",
      effort: "high",
    },
  ]);
  assert.equal(page.made.length, 1);
});

test("the box closed during the new upload of a day-old file makes no thread", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const uploads = heldUploads(t);
  const page = await box(t, {}, created(agentStart()));
  page.write("message", "Match this");
  await page.attach(uploads, "old");
  t.mock.timers.setTime(24 * 60 * 60 * 1_000);
  await page.create();
  await act(async () => cleanup());
  assert.equal(uploads[1]?.aborted, true);
  await act(async () => {
    uploads[1]?.accept("new");
    await setImmediate();
  });
  assert.deepEqual([await page.sent(), page.made], [[], []]);
});

test("a notice that comes during the new upload stops the message, and the title then makes the thread", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 0 });
  const uploads = heldUploads(t);
  const page = await box(t, {}, created());
  page.write("title", "One height");
  page.write("message", "Match this");
  await page.attach(uploads, "old");
  t.mock.timers.setTime(24 * 60 * 60 * 1_000);
  await page.create();
  page.change({ spent });
  await page.create();
  assert.deepEqual(await page.sent(), [{ title: "One height" }]);
});

test("a kept draft fills the box, with the start branch that the reader picked", async (t) => {
  const page = await box(
    t,
    {
      kept: {
        title: "One height",
        message: "Do it",
        files: [],
        model: { model: "sonnet", effort: "low" },
        picked: "release/1.2",
      },
    },
    created(agentStart()),
  );
  await page.create();
  assert.deepEqual(await page.sent(), [
    {
      title: "One height",
      startBranch: "release/1.2",
      message: "Do it",
      model: "sonnet",
      effort: "low",
    },
  ]);
});

test("with no time left, the notice takes the message's place, and a title still makes a thread", async (t) => {
  const page = await box(t, { access: { spent } }, created());
  assert.equal(page.message(), null);
  assert.equal(page.refuses(), true);
  page.write("title", "One height");
  await page.create();
  assert.deepEqual(await page.sent(), [{ title: "One height" }]);
});

test("while Mokly cannot use the reader's GitHub token, the sign-in notice stands for the whole box", async (t) => {
  const page = await box(t, { access: { signInRequired: true } });
  assert.deepEqual(
    [page.title(), page.message(), screen.queryByTestId("new-thread-create")],
    [null, null, null],
  );
});

for (const [reason, says, action] of [
  ["branch-refused", "The branch couldn’t be created on GitHub.", "Try again"],
  [
    "start-branch-missing",
    "The start branch is no longer on GitHub. Pick another branch.",
    "Create thread",
  ],
] as const satisfies [ApiReason, string, string][])
  test(`after ${reason} the box says the cause and keeps both fields`, async (t) => {
    const page = await box(t, {}, refused(reason));
    page.write("title", "One height");
    page.write("message", "Do it");
    await page.create();
    assert.ok(screen.getByRole("alert").textContent?.includes(says));
    assert.ok(screen.getByRole("button", { name: action }));
    const values = [page.title(), page.message()].map((field) =>
      field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement
        ? field.value
        : undefined,
    );
    assert.deepEqual(values, ["One height", "Do it"]);
    assert.deepEqual(page.made, []);
  });
