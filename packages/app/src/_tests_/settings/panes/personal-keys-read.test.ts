import assert from "node:assert/strict";
import { test } from "node:test";

import type { Middleware } from "openapi-fetch";

import { api } from "../../../api/client";
import type { AccountProject } from "../../../api/types";
import { readPersonalKeys } from "../../../settings/panes/personal-keys-read";

/**
 * What the Personal API keys pane reads for its key picker: the reader's
 * keys and the account project list, answered here at the API client, page
 * by page, as the API pages them.
 */

/** One project of the account list, with each field the test sets. */
function project(over: Partial<AccountProject>): AccountProject {
  return {
    id: "01994f10-0000-7000-8000-0000000000c1",
    name: "Website",
    slug: "website",
    workspaceSlug: "acme",
    workspaceName: "Acme",
    ...over,
  };
}

/** One page of a list, and the cursor that continues it. */
function page(items: unknown[], nextCursor: string | null) {
  return new Response(JSON.stringify({ items, nextCursor }), {
    headers: { "content-type": "application/json" },
  });
}

/**
 * Answer the account project list with `pages`, the page that each cursor
 * asks for, and every other list, the reader's keys included, with one empty
 * page, recording the path and the cursor of every request.
 */
async function readWith(pages: ReadonlyMap<string | null, Response>) {
  const asked: [path: string, cursor: string | null][] = [];
  const interceptor: Middleware = {
    onRequest({ request }) {
      const url = new URL(request.url);
      const cursor = url.searchParams.get("cursor");
      asked.push([url.pathname, cursor]);
      const listed =
        url.pathname === "/v1/account/projects" ? pages.get(cursor) : undefined;
      return listed ?? page([], null);
    },
  };
  api.use(interceptor);
  try {
    return { read: await readPersonalKeys(), asked };
  } finally {
    api.eject(interceptor);
  }
}

test("the key picker offers every project of the account list, page after page", async () => {
  // Twenty-one pages of one project each, so neither the first page nor the
  // reference lists' cap of twenty pages ends the read.
  const pages = new Map<string | null, Response>();
  for (let number = 1; number <= 21; number += 1)
    pages.set(
      number === 1 ? null : "c" + (number - 1),
      page(
        [project({ id: "p" + number, name: "Project " + number })],
        number === 21 ? null : "c" + number,
      ),
    );

  const { read, asked } = await readWith(pages);

  assert.equal(read.projects.length, 21);
  assert.deepEqual(read.projects[0], { value: "p1", label: "Project 1" });
  assert.deepEqual(read.projects[20], { value: "p21", label: "Project 21" });
  assert.equal(
    asked.filter(([path]) => path === "/v1/account/projects").length,
    21,
  );
  assert.deepEqual(
    asked.filter(([path]) => path !== "/v1/account/projects"),
    [["/v1/account/api-keys", null]],
  );
});

test("the key picker uses project addresses when display names match", async () => {
  const listed = [
    project({ id: "p1", name: "Website" }),
    project({ id: "p2", name: "Website", slug: "website-preview" }),
    // A project the reader opens through a direct grant, whose workspace
    // they cannot read, so the list names no workspace.
    project({
      id: "p3",
      name: "Website",
      workspaceSlug: "globex",
      workspaceName: null,
    }),
    project({ id: "p4", name: "Docs", slug: "documentation" }),
  ];

  const { read } = await readWith(new Map([[null, page(listed, null)]]));

  assert.deepEqual(read.projects, [
    { value: "p1", label: "acme/website" },
    { value: "p2", label: "acme/website-preview" },
    { value: "p3", label: "globex/website" },
    { value: "p4", label: "Docs" },
  ]);
});
