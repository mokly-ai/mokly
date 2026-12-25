import { mock } from "node:test";

import { createElement } from "react";

import { ApiError } from "../../api/errors";
import type { HistoryEntry } from "../../api/types";
import type { HistoryPage } from "../../data/history";
import { answers, failures } from "../resource-doubles";
import { draw } from "../server-render";

import { historyEntry } from "./history-fixtures";

/**
 * History drawn over answered reads, in New York's time zone at a fixed
 * clock, and the words and addresses of its groups' rows. Dates and times
 * read in US English, the locale that `register-web.mjs` gives every test.
 */

// Day groups and times follow the reader's time zone.
process.env.TZ = "America/New_York";

/** The reader's clock: 10:00 on 24 December in New York. */
const now = Date.parse("2026-12-24T15:00:00Z");

export const sha = (digit: string) => digit.repeat(40);

export const longTitle =
  "Move the whole checkout flow onto the new form components and drop the old validation helpers that nothing uses";

/** A branch's commits, newest first, as `listHistory` gives them. */
export const commits: HistoryEntry[] = [
  historyEntry({
    sha: sha("a"),
    title: "Tighten the hero spacing",
    author: "Cal Moore",
    time: "2026-12-24T14:30:00Z",
  }),
  historyEntry({
    sha: sha("b"),
    title: "Add the pricing table",
    author: "Cal Moore",
    time: "2026-12-24T13:00:00Z",
    publicationId: "p-b",
  }),
  // 22:30 on 23 December in New York, which is already the 24th in UTC.
  historyEntry({
    sha: sha("c"),
    title: "Rename Plans to Pricing",
    author: "Alex Kim",
    time: "2026-12-24T03:30:00Z",
    failedBuildId: "b-c",
  }),
  historyEntry({
    sha: sha("d"),
    title: longTitle,
    author: "Alex Kim",
    time: "2026-12-23T15:00:00Z",
  }),
  // A commit that the list has not read: no title and no author.
  historyEntry({ sha: sha("e"), time: "2026-12-13T21:40:00Z" }),
];

/**
 * History of `main` over `read`, as static markup. With no `read`, it has no
 * answer yet and waits; with `failed`, its read failed.
 */
export async function drawHistory(
  read: HistoryPage | null,
  shown: { shownCommit?: string; publicationId?: string; commit?: string },
  options: { query?: string; failed?: boolean } = {},
) {
  const { HistoryPanel } = await import("../../viewer/panels/history");
  const { useHistoryRead } = await import("../../viewer/panels/history-read");
  answers.clear();
  failures.clear();
  if (read) answers.set("viewer-history:", read);
  if (options.failed)
    failures.set(
      "viewer-history:",
      new ApiError({
        code: "unavailable",
        reason: "unavailable",
        message: "Try again shortly.",
        requestId: "01994f10-0000-7000-8000-0000000000dd",
        status: 503,
      }),
    );
  function Palette() {
    const history = useHistoryRead({
      projectId: "proj",
      workspaceSlug: "w",
      projectSlug: "p",
      ...shown,
      refLabel: "main",
      publicationRef: { kind: "branch", name: "main" },
      onFollow: () => undefined,
    });
    return createElement(HistoryPanel, {
      refLabel: "main",
      query: options.query ?? "",
      onQuery: () => undefined,
      field: { label: "Search" },
      history,
      onChoose: () => undefined,
    });
  }
  mock.timers.enable({ apis: ["Date"], now });
  try {
    return draw({}, createElement(Palette));
  } finally {
    mock.timers.reset();
  }
}

/** Each group's label, and each of its rows' words and addresses. */
export function groups(html: string) {
  return html
    .split("<section")
    .slice(1)
    .map((section) => ({
      label:
        /fo-group-label[^>]*>([^<]*)</.exec(section)?.[1] ??
        /aria-label="([^"]*)"/.exec(section)?.[1],
      rows: [...section.matchAll(/<li[\s\S]*?<\/li>/g)].map(([row]) => ({
        words: [...row.matchAll(/>([^<]+)</g)].map((text) => text[1].trim()),
        links: [...row.matchAll(/href="([^"]*)"/g)].map((link) => link[1]),
      })),
    }));
}

export const at = (digit: string) => "/w/p/branches/main?commit=" + sha(digit);
