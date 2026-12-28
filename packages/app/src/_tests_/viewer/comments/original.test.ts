import "../../dom";

import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";

import { shownCommit, thread } from "../../data/comment-fixtures";

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "expo-router")
      return {
        url: new URL("../../press-doubles.ts", import.meta.url).href,
        shortCircuit: true,
      };
    return next(specifier, context);
  },
});

const placeNote = import("../../../viewer/comments/place-note");

const project = { workspaceSlug: "acme", slug: "shop" };
const desktopDark = {
  commit: shownCommit,
  screenPath: "app/settings",
  viewport: "desktop",
  colorScheme: "dark",
  part: { kind: "screen" },
} as const;

/** The path and the query keys of one address, so key order does not count. */
function parts(href: string) {
  const url = new URL(href, "https://app.example");
  return {
    path: url.pathname,
    query: Object.fromEntries(url.searchParams),
  };
}

test("View original opens the thread's branch at its commit, with its screen and view", async () => {
  const { originalHref } = await placeNote;
  assert.deepEqual(
    parts(originalHref(project, thread({ anchor: desktopDark }))),
    {
      path: "/acme/shop/branches/cal/hero",
      query: {
        commit: shownCommit,
        catalogueScreen: "app/settings",
        viewport: "desktop",
        scheme: "dark",
      },
    },
  );
});

test("View original opens a pull request's thread on the pull request", async () => {
  const { originalHref } = await placeNote;
  assert.deepEqual(
    parts(
      originalHref(project, thread({ pullRequest: 42, anchor: desktopDark })),
    ),
    {
      path: "/acme/shop/pull-requests/42",
      query: {
        commit: shownCommit,
        catalogueScreen: "app/settings",
        viewport: "desktop",
        scheme: "dark",
      },
    },
  );
});
