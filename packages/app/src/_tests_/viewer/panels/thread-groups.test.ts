import "../../dom";

import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate } from "node:timers/promises";

import { act, renderHook } from "@testing-library/react";

import type { OpenedReference, Thread } from "../../../data/threads";
import type { ThreadOpening } from "../../../viewer/panels/open-thread";
import type { RefPlace } from "../../../viewer/panels/refs-read";
import type {
  PaletteWork,
  ThreadPlace,
} from "../../../viewer/panels/threads-read";
import type { RefRow } from "../../../viewer/ref-row";
import type { ProjectThreads } from "../../../viewer/threads/scope";
import { apiFailure } from "../../api-responses";
import { agentRequests } from "../../data/agent-fixtures";
import { thread } from "../../data/thread-fixtures";

import { branch, noOpening, palette, titles } from "./palette-fixtures";

/*
 * The threads in the command palette: the groups of its Threads tab, what a
 * row shows, and the open of a reference that belongs to no thread.
 */

const base = "/acme/catalogue";
const cards = thread();
const footer = thread({
  id: "thread-2",
  shortId: "b2c3d4e5",
  title: "Rework the footer",
  branch: "alex/footer",
});
const past = thread({
  id: "thread-3",
  shortId: "c3d4e5f6",
  title: "Old banner",
  branch: "alex/banner",
  archivedAt: "2026-12-08T12:00:00Z",
});

function pull(number: number, title: string, head?: string): RefRow {
  return {
    ref: { kind: "pull-request", number },
    title: `#${number} ${title}`,
    branch: head,
    ready: null,
    newest: null,
    newestBuild: null,
  };
}

/** Three threads, and references of which three belong to none. */
const work: PaletteWork = {
  refs: {
    branches: [
      branch("main"),
      branch("alex/footer"),
      branch("alex/banner"),
      branch("loose"),
    ],
    pullRequests: [
      pull(8, "Rework the footer", "alex/footer"),
      pull(9, "Name the pull request", "loose-pull"),
      // No branch of the repository heads the pull request of a fork.
      pull(10, "Fix from a fork"),
    ],
    truncated: false,
  },
  active: [cards, footer],
  archived: [past],
};

function placed(over: Partial<ThreadPlace> = {}, moves: string[] = []) {
  const put: Thread[] = [];
  const place: RefPlace = {
    workspaceSlug: "acme",
    projectSlug: "catalogue",
    onFollow: (href) => moves.push(href),
    threads: {
      threads: {
        put: (thread) => put.push(thread),
      } as Partial<ProjectThreads> as ProjectThreads,
      defaultBranch: "main",
      shown: undefined,
      canOpen: true,
      ...over,
    },
  };
  return { place, put, moves };
}

/** The groups for a search, with the rows' presses recorded. */
async function groups(
  query: string,
  place: RefPlace,
  opening: ThreadOpening = noOpening,
) {
  await palette();
  const { threadGroups } = await import("../../../viewer/panels/thread-groups");
  return threadGroups(work, place, query, opening);
}

/** An open of references that records each one and runs nothing. */
function recorded() {
  const opened: OpenedReference[] = [];
  const restored: string[] = [];
  const opening: ThreadOpening = {
    ...noOpening,
    open: (_row, reference) => opened.push(reference),
    restore: (_row, threadId) => restored.push(threadId),
  };
  return { opened, restored, opening };
}

test("the default branch leads the threads, and only the references of no thread stand under them", async () => {
  assert.deepEqual(titles(await groups("", placed().place)), [
    ["Threads", ["main", cards.title, footer.title]],
    ["Archived", []],
    [
      "Add from a branch or pull request",
      ["loose", "#9 Name the pull request", "#10 Fix from a fork"],
    ],
  ]);
});

test("a search matches a thread's title and its branch, and finds an archived thread", async () => {
  const { place } = placed();
  const rows = async (query: string) =>
    titles(await groups(query, place)).map(([, found]) => found);
  assert.deepEqual(await rows("footer"), [[footer.title], [], []]);
  assert.deepEqual(await rows("jo/london"), [[cards.title], [], []]);
  assert.deepEqual(await rows("banner"), [[], [past.title], []]);
});

test("a thread's row leads to its address, and the shown thread says Current", async () => {
  const [threads] = await groups("", placed({ shown: cards.id }).place);
  assert.deepEqual(
    threads?.rows.map((row) => [row.href, row.mark, row.detail]),
    [
      [base + "/branches/main", undefined, "Default branch"],
      [base + "/threads/k3v9x2ab", undefined, "jo/london-1234"],
      [base + "/threads/b2c3d4e5", undefined, "alex/footer"],
    ],
  );
  const named = placed({ shown: cards.id }).place;
  const [there] = await groups("", {
    ...named,
    address: { kind: "branch", name: cards.branch },
  });
  assert.deepEqual(
    there?.rows.map((row) => row.mark),
    [undefined, "Current", undefined],
  );
});

test("a reader who can start opens a loose reference as a thread, restores an archived thread by its ID, and opens a fork's pull request at its own address", async () => {
  const { opened, restored, opening } = recorded();
  const { place, moves } = placed();
  const [, , loose] = await groups("", place, opening);
  for (const row of loose?.rows ?? []) row.onFollow?.();
  const [, archived] = await groups("banner", place, opening);
  archived?.rows[0]?.onFollow?.();
  assert.deepEqual(opened, [{ branch: "loose" }, { pullRequest: 9 }]);
  assert.deepEqual(restored, [past.id]);
  assert.deepEqual(moves, [base + "/pull-requests/10"]);
});

test("a reviewer follows a loose reference and an archived thread, and makes no thread", async () => {
  const { opened, restored, opening } = recorded();
  const { place, moves } = placed({ canOpen: false });
  const [, , loose] = await groups("", place, opening);
  for (const row of loose?.rows ?? []) row.onFollow?.();
  const [, archived] = await groups("banner", place, opening);
  archived?.rows[0]?.onFollow?.();
  assert.deepEqual(opened, []);
  assert.deepEqual(restored, []);
  assert.deepEqual(moves, [
    base + "/branches/loose",
    base + "/pull-requests/9",
    base + "/pull-requests/10",
    base + "/threads/c3d4e5f6",
  ]);
});

/** The palette's open of a reference over the API's answers. */
async function openings(t: TestContext, ...answers: Response[]) {
  await palette();
  const { useThreadOpening } =
    await import("../../../viewer/panels/open-thread");
  const { place, put, moves } = placed();
  const requests = agentRequests(t, ...answers);
  const hook = renderHook(() => useThreadOpening("project", place));
  return {
    requests,
    put,
    moves,
    hook,
    async open() {
      await act(async () => {
        hook.result.current.open("row", { branch: "loose" });
        await setImmediate();
      });
    },
  };
}

test("an open goes to the thread that the server made, once it answers", async (t) => {
  const page = await openings(t, Response.json(footer));
  await page.open();
  assert.deepEqual(await page.requests[0]?.json(), { branch: "loose" });
  assert.deepEqual(page.put, [footer]);
  assert.deepEqual(page.moves, [base + "/threads/b2c3d4e5"]);
});

test("a restore names the thread, and goes to it on the branch that it has now", async (t) => {
  const moved = { ...past, branch: "jo/table", archivedAt: null };
  const page = await openings(t, Response.json(moved));
  await act(async () => {
    page.hook.result.current.restore("row", past.id);
    await setImmediate();
  });
  const [request] = page.requests;
  assert.equal(request?.method, "PATCH");
  assert.match(request.url, new RegExp(`/threads/${past.id}$`));
  assert.deepEqual(await request.json(), { archived: false });
  assert.deepEqual(page.put, [moved]);
  assert.deepEqual(page.moves, [base + "/threads/" + past.shortId]);
});

test("a refused open says its cause and moves nobody, and a reader who closed the palette stays", async (t) => {
  const { status, body } = apiFailure("unavailable");
  const page = await openings(
    t,
    new Response(body, {
      status,
      headers: { "content-type": "application/json" },
    }),
    Response.json(footer),
  );
  await page.open();
  assert.equal(
    page.hook.result.current.cause,
    "Mokly is busy. Try again in a moment.",
  );
  assert.deepEqual(page.moves, []);
  act(() => page.hook.result.current.open("row", { branch: "loose" }));
  page.hook.unmount();
  await setImmediate();
  assert.deepEqual(page.moves, []);
});
