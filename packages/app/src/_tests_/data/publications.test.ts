import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../api/client";
import {
  followPages,
  listScreens,
  readyPublicationAt,
  referencePageLimit,
} from "../../data/publications";
import type { Page } from "../../data/publications";
import { publication } from "../viewer/fixtures";

/** A list of `total` numbers served `size` at a time, recording what was asked. */
function paged(
  total: number,
  size: number,
): {
  read: (cursor?: string) => Promise<Page<number>>;
  asked: () => (string | undefined)[];
} {
  const cursors: (string | undefined)[] = [];
  return {
    asked: () => cursors,
    read: (cursor?: string) => {
      cursors.push(cursor);
      const from = cursor === undefined ? 0 : Number(cursor);
      const items = Array.from(
        { length: Math.min(size, total - from) },
        (_unused, index) => from + index,
      );
      const next = from + items.length;
      return Promise.resolve({
        items,
        nextCursor: next < total ? String(next) : null,
      });
    },
  };
}

test("a list shorter than one page is read once", async () => {
  const list = paged(3, 50);
  assert.deepEqual(await followPages(list.read), {
    items: [0, 1, 2],
    truncated: false,
  });
  assert.deepEqual(list.asked(), [undefined]);
});

test("the cursor is followed until the list is exhausted", async () => {
  const list = paged(61, 50);
  const { items, truncated } = await followPages(list.read);
  assert.equal(items.length, 61);
  // The order the API returned the rows in is the order the panel shows them.
  assert.deepEqual(items.slice(0, 2), [0, 1]);
  assert.equal(items[60], 60);
  assert.equal(truncated, false);
  assert.deepEqual(list.asked(), [undefined, "50"]);
});

test("an exhausted list is not asked one more time", async () => {
  // The last page carries no cursor, so a loop that asked again would read a
  // page the API never offered.
  const list = paged(100, 50);
  await followPages(list.read);
  assert.deepEqual(list.asked(), [undefined, "50"]);
});

test("a list that never ends stops at the documented cap and says so", async () => {
  const endless = {
    asked: 0,
    read(): Promise<Page<number>> {
      endless.asked += 1;
      return Promise.resolve({ items: [endless.asked], nextCursor: "more" });
    },
  };
  const { items, truncated } = await followPages(() => endless.read());
  assert.equal(endless.asked, referencePageLimit);
  assert.equal(items.length, referencePageLimit);
  // The whole reason the shape is not a bare array: a capped read that
  // answered with only its rows would look exactly like a complete one.
  assert.equal(truncated, true);
});

test("a list that ends exactly on the cap is not called truncated", async () => {
  // The last page carries no cursor, so the walk ended because the list did,
  // even though it used every page it was allowed.
  const list = paged(referencePageLimit * 50, 50);
  const { items, truncated } = await followPages(list.read);
  assert.equal(items.length, referencePageLimit * 50);
  assert.equal(truncated, false);
});

for (const total of [
  103,
  referencePageLimit * 50,
  referencePageLimit * 50 + 1,
]) {
  test(`Share reads ordered screen pages with ${total} rows`, async () => {
    const list = paged(total, 50);
    const screen = (index: number) => ({
      path: `screen-${String(index).padStart(4, "0")}`,
      title: `Title ${total - index}`,
      views: [{ viewport: "desktop", colorScheme: "light" }],
    });
    const interceptor: Middleware = {
      async onRequest({ request }) {
        const cursor = new URL(request.url).searchParams.get("cursor");
        const page = await list.read(cursor ?? undefined);
        return new Response(
          JSON.stringify({ ...page, items: page.items.map(screen) }),
          { headers: { "content-type": "application/json" } },
        );
      },
    };
    api.use(interceptor);
    try {
      const result = await listScreens("project", "publication");
      const loaded = Math.min(total, referencePageLimit * 50);
      assert.deepEqual(
        list.asked(),
        Array.from({ length: Math.ceil(loaded / 50) }, (_unused, index) =>
          index === 0 ? undefined : String(index * 50),
        ),
        "Share follows every offered cursor up to the cap",
      );
      assert.deepEqual(result, {
        items: Array.from({ length: loaded }, (_unused, index) =>
          screen(index),
        ),
        truncated: total > loaded,
      });
    } finally {
      api.eject(interceptor);
    }
  });
}

test("a commit address reads its reference's publications at that commit and takes only a ready one of that head", async () => {
  const sha = "72d6047e8b1c5a93f0d24e6b7a1c8f35e09d4b21";
  let sent: Request | undefined;
  const rows = [
    publication({ id: "other", headSha: "1".repeat(40) }),
    publication({ id: "failed", headSha: sha, state: "failed" }),
    publication({ id: "ready", headSha: sha }),
  ];
  const interceptor: Middleware = {
    onRequest({ request }) {
      sent = request;
      return Response.json({ items: rows, nextCursor: null });
    },
  };
  api.use(interceptor);
  try {
    const ref = { kind: "pull-request", number: 14 } as const;
    const found = await readyPublicationAt("project", ref, sha);
    assert.equal(found?.id, "ready");
    assert.ok(sent);
    assert.deepEqual(
      [...new URL(sent.url).searchParams],
      [
        ["pullRequest", "14"],
        ["commit", sha],
      ],
    );
    // A server that ignores the filter shows no other head.
    rows.pop();
    assert.equal(await readyPublicationAt("project", ref, sha), undefined);
  } finally {
    api.eject(interceptor);
  }
});
