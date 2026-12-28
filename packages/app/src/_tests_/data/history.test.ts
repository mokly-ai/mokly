import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import type { HistoryEntry } from "../../api/types";
import { readHistory } from "../../data/history";
import type { ShownCommit } from "../../data/history";
import type { PublicationRef } from "../../data/publications";
import { historyEntry } from "../viewer/history-fixtures";

const ref = { kind: "branch", name: "main" } as const;

const newer = "1111111111111111111111111111111111111111";
const older = "2222222222222222222222222222222222222222";

/** A page of newer commits, which has more pages behind it. */
const page = [
  historyEntry({ sha: newer, title: "Tighten the hero spacing" }),
  historyEntry({ title: "Add the pricing table", publicationId: "p-new" }),
];

/** The commit on the stage, older than every commit of the page. */
const olderRow = historyEntry({ sha: older, title: "Set up the screens" });

/**
 * Reads History while the API answers `pages` for the page and `commits` for
 * a read through the commit filter, and records the query of each read.
 * `later` holds the pages behind `commits`, and a page past them fails.
 * `failing` makes the commit read fail.
 */
async function read(
  shown: ShownCommit,
  options: {
    commits?: HistoryEntry[];
    later?: (HistoryEntry[] | "failing")[];
    failing?: boolean;
    reference?: PublicationRef;
  } = {},
) {
  const asked: string[] = [];
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    });
  const interceptor: Middleware = {
    onRequest({ request }) {
      const url = new URL(request.url);
      asked.push(url.pathname + url.search);
      if (!url.pathname.endsWith("/history"))
        return json({ error: { reason: "not-found", message: "" } }, 404);
      if (!url.searchParams.has("commit"))
        return json({ items: page, nextCursor: "c2" });
      if (options.failing)
        return json({ error: { reason: "internal", message: "down" } }, 500);
      const { commits = [olderRow], later = [] } = options;
      const at = Number(url.searchParams.get("cursor") ?? 0);
      const items = [commits, ...later][at];
      if (items === "failing")
        return json({ error: { reason: "internal", message: "down" } }, 500);
      return json({
        items,
        nextCursor: at < later.length ? String(at + 1) : null,
      });
    },
  };
  api.use(interceptor);
  try {
    const result = await readHistory("proj", options.reference ?? ref, shown);
    return { result, asked };
  } finally {
    api.eject(interceptor);
  }
}

test("a page that holds the commit on the stage is History's one read", async () => {
  const { result, asked } = await read({ commit: newer });
  assert.deepEqual(result, { items: page });
  // History reads one page and follows no cursor.
  assert.deepEqual(asked, ["/v1/projects/proj/history?branch=main"]);
});

test("a commit older than the page is read through the commit filter and pinned", async () => {
  const { result, asked } = await read({ commit: older });
  assert.deepEqual(result, { items: page, pinned: olderRow });
  assert.deepEqual(asked, [
    "/v1/projects/proj/history?branch=main",
    "/v1/projects/proj/history?branch=main&commit=" + older,
  ]);
  const pull = await read(
    { commit: older },
    { reference: { kind: "pull-request", number: 7 } },
  );
  assert.deepEqual(pull.asked, [
    "/v1/projects/proj/history?pullRequest=7",
    "/v1/projects/proj/history?pullRequest=7&commit=" + older,
  ]);
});

test("the pinned upload is the one on the stage when its commit has several", async () => {
  const first = historyEntry({ sha: older, publicationId: "p-b" });
  const shown = historyEntry({ sha: older, publicationId: "p-a" });
  const named = await read(
    { commit: older, publicationId: "p-a" },
    { commits: [first, shown] },
  );
  assert.deepEqual(named.result.pinned, shown);
  const unnamed = await read({ commit: older }, { commits: [first, shown] });
  assert.deepEqual(unnamed.result.pinned, first);
});

test("a page with another upload of the commit on the stage pins the upload on the stage", async () => {
  const shown = historyEntry({ sha: newer, publicationId: "p-1" });
  const other = historyEntry({ sha: newer, publicationId: "p-9" });
  const { result, asked } = await read(
    { commit: newer, publicationId: "p-1" },
    { commits: [other, shown] },
  );
  assert.deepEqual(result, { items: page, pinned: shown });
  assert.deepEqual(asked, [
    "/v1/projects/proj/history?branch=main",
    "/v1/projects/proj/history?branch=main&commit=" + newer,
  ]);
});

test("a failed upload on the stage is pinned by its upload's ID", async () => {
  const failed = (uploadId?: string) =>
    historyEntry({ sha: older, uploadId, uploadFailed: true });
  const shown = { commit: older, publicationId: "p-1" };
  const { result } = await read(shown, {
    commits: [failed("p-9"), failed("p-1")],
  });
  assert.deepEqual(result.pinned, failed("p-1"));
  // An older API sends no upload ID, and names a ready upload by its render.
  const ready = { sha: older, publicationId: "p-1", uploadId: undefined };
  const unnamed = await read(shown, {
    commits: [failed(), historyEntry(ready)],
  });
  assert.equal(unnamed.result.pinned?.publicationId, "p-1");
});

test("an upload behind pages of newer uploads of its commit is still pinned", async () => {
  const upload = (uploadId: string, ready = false) =>
    historyEntry({
      sha: older,
      uploadId,
      publicationId: ready ? uploadId : null,
      uploadFailed: !ready,
    });
  const shown = { commit: older, publicationId: "p-1" };
  const found = await read(shown, {
    commits: [upload("p-9")],
    later: [[upload("p-8")], [upload("p-1", true)], "failing"],
  });
  assert.deepEqual(found.result.pinned, upload("p-1", true));
  // The search stops at the page that holds the upload.
  const filtered = "/v1/projects/proj/history?branch=main&commit=" + older;
  assert.deepEqual(found.asked.slice(1), [
    filtered,
    filtered + "&cursor=1",
    filtered + "&cursor=2",
  ]);
  // When no row is that upload, the commit's first row stands for it.
  const absent = await read(shown, {
    commits: [upload("p-9")],
    later: [[upload("p-8")]],
  });
  assert.deepEqual(absent.result.pinned, upload("p-9"));
  // A later page that fails fails the search, so the page stands alone.
  const down = await read(shown, {
    commits: [upload("p-9")],
    later: ["failing"],
  });
  assert.deepEqual(down.result, { items: page });
  // A stage that names no upload needs the first page only.
  const unnamed = await read(
    { commit: older },
    { commits: [upload("p-9")], later: ["failing"] },
  );
  assert.deepEqual(unnamed.result.pinned, upload("p-9"));
});

test("a commit of a linked project keeps its one row when the stage holds an older render of it", async () => {
  // The row names the newest render of the commit, whichever the stage shows.
  const row = historyEntry({ sha: newer, publicationId: "p-9" });
  const { result } = await read(
    { commit: newer, publicationId: "p-1" },
    { commits: [row] },
  );
  assert.deepEqual(result, { items: page });
});

test("a page that holds the upload on the stage is History's one read", async () => {
  const { sha } = page[1];
  const { result, asked } = await read({ commit: sha, publicationId: "p-new" });
  assert.deepEqual(result, { items: page });
  assert.equal(asked.length, 1);
});

test("History shows its page alone when the commit's read fails or the list lost the commit", async () => {
  const failed = await read({ commit: older }, { failing: true });
  assert.deepEqual(failed.result, { items: page });
  // The page answers also when it lists only another render of the commit.
  const other = await read(
    { commit: newer, publicationId: "p-1" },
    { failing: true },
  );
  assert.deepEqual(other.result, { items: page });
  assert.equal(other.asked.length, 2);
  // A force push between the two reads can take the commit out of the list.
  const gone = await read({ commit: older }, { commits: [] });
  assert.deepEqual(gone.result, { items: page });
});

test("a stage with no commit reads the page alone", async () => {
  const { result, asked } = await read({});
  assert.deepEqual(result, { items: page });
  assert.equal(asked.length, 1);
});
