import assert from "node:assert/strict";
import { test } from "node:test";

import {
  at,
  commits,
  drawHistory,
  groups,
  longTitle,
  sha,
} from "./history-draw";
import { historyEntry } from "./history-fixtures";

test("commits stand by day in the reader's time zone, each with its title, author, time and short SHA", async () => {
  const { html } = await drawHistory({ items: commits }, {});
  assert.deepEqual(
    groups(html).map((group) => [group.label, group.rows.map((r) => r.words)]),
    [
      [
        "Today",
        [
          ["Tighten the hero spacing", "Cal Moore · 09:30 AM", "aaaaaaa"],
          ["Add the pricing table", "Cal Moore · 08:00 AM", "bbbbbbb"],
        ],
      ],
      [
        "Yesterday",
        [
          [
            "Rename Plans to Pricing",
            "Alex Kim · 10:30 PM",
            "ccccccc",
            "Build failed",
          ],
          [longTitle, "Alex Kim · 10:00 AM", "ddddddd"],
        ],
      ],
      // A row with no title names its time.
      ["Dec 13", [["04:40 PM", "eeeeeee"]]],
    ],
  );
  assert.match(html, /fo-canvas-row-title">04:40 PM</);
  assert.equal(
    /Ready|Publishing|Unable to publish|Opens live/.test(html),
    false,
  );
  // The groups follow their first rows, and a day that comes back joins its
  // group, because commit times can be out of order in the list.
  const outOfOrder = await drawHistory(
    { items: [commits[2], commits[0], commits[3]] },
    {},
  );
  assert.deepEqual(
    groups(outOfOrder.html).map((group) => [
      group.label,
      group.rows.map((row) => row.words[2]),
    ]),
    [
      ["Yesterday", ["ccccccc", "ddddddd"]],
      ["Today", ["aaaaaaa"]],
    ],
  );
});

test("every row opens its commit, and Build failed is a link of its own to the build", async () => {
  const { html } = await drawHistory({ items: commits }, {});
  assert.deepEqual(
    groups(html).flatMap((group) => group.rows.map((row) => row.links)),
    [
      [at("a")],
      [at("b")],
      // The commit whose build failed still opens, and its end opens the build.
      [at("c"), "/w/p/builds/b-c"],
      [at("d")],
      [at("e")],
    ],
  );
});

test("the commit on the stage says Current, and its row stops being a link once the address names it", async () => {
  const atBranch = await drawHistory(
    { items: commits },
    { shownCommit: sha("c") },
  );
  const rows = groups(atBranch.html).flatMap((group) => group.rows);
  assert.deepEqual(rows[2], {
    words: [
      "Rename Plans to Pricing",
      "Alex Kim · 10:30 PM",
      "ccccccc",
      "Current",
    ],
    links: [at("c")],
  });
  assert.equal(atBranch.html.match(/>Current</g)?.length, 1);
  const atCommit = await drawHistory(
    { items: commits },
    { shownCommit: sha("c"), commit: sha("c") },
  );
  assert.deepEqual(groups(atCommit.html).flatMap((g) => g.rows)[2].links, []);
});

test("a commit older than the page stands first, pinned, with its date", async () => {
  const pinned = historyEntry({
    sha: sha("f"),
    title: "Set up the screens",
    author: "Cal Moore",
    time: "2026-03-02T15:05:00Z",
  });
  const { html } = await drawHistory(
    { items: commits, pinned },
    { shownCommit: sha("f"), commit: sha("f") },
  );
  const [first, ...rest] = groups(html);
  assert.deepEqual(first, {
    label: "Open commit",
    rows: [
      {
        words: [
          "Set up the screens",
          "Cal Moore · Mar 2, 10:05 AM",
          "fffffff",
          "Current",
        ],
        links: [],
      },
    ],
  });
  assert.match(html, /fo-canvas-row-current fo-canvas-row-pinned/);
  assert.deepEqual(
    rest.map((group) => group.label),
    ["Today", "Yesterday", "Dec 13"],
  );
  // A pinned commit with no title names its date and time.
  const untitled = await drawHistory(
    {
      items: commits,
      pinned: historyEntry({ sha: sha("f"), time: pinned.time }),
    },
    { shownCommit: sha("f") },
  );
  assert.deepEqual(groups(untitled.html)[0].rows[0].words, [
    "Mar 2, 10:05 AM",
    "fffffff",
    "Current",
  ]);
});

test("a project with no GitHub link lists its uploads, whose only status is Upload failed", async () => {
  const shared = sha("9");
  const uploads = [
    historyEntry({
      sha: sha("3"),
      time: "2026-12-24T14:05:00Z",
      uploadFailed: true,
    }),
    historyEntry({
      sha: shared,
      time: "2026-12-24T13:20:00Z",
      publicationId: "p-2",
    }),
    historyEntry({
      sha: shared,
      time: "2026-12-24T12:12:00Z",
      publicationId: "p-1",
    }),
  ];
  const { html } = await drawHistory(
    { items: uploads },
    { shownCommit: shared, publicationId: "p-1" },
  );
  assert.deepEqual(groups(html), [
    {
      label: "Today",
      rows: [
        { words: ["09:05 AM", "3333333", "Upload failed"], links: [] },
        {
          words: ["08:20 AM", "9999999"],
          links: ["/w/p/branches/main?commit=" + shared],
        },
        // Only the upload on the stage says Current.
        {
          words: ["07:12 AM", "9999999", "Current"],
          links: ["/w/p/branches/main?commit=" + shared],
        },
      ],
    },
  ]);
});

test("only the upload on the stage says Current beside a page with another upload of its commit", async () => {
  const upload = (publicationId: string) =>
    historyEntry({
      sha: sha("9"),
      time: "2026-12-24T12:12:00Z",
      publicationId,
    });
  const shown = { shownCommit: sha("9"), publicationId: "p-1" };
  const pinned = await drawHistory(
    { items: [upload("p-9")], pinned: upload("p-1") },
    shown,
  );
  assert.deepEqual(
    groups(pinned.html).map((g) => [g.label, g.rows.map((r) => r.words)]),
    [
      ["Open commit", [["Dec 24, 07:12 AM", "9999999", "Current"]]],
      ["Today", [["07:12 AM", "9999999"]]],
    ],
  );
  // A linked project has one row for the commit, which names its newest render.
  const linked = await drawHistory({ items: [upload("p-9")] }, shown);
  assert.deepEqual(groups(linked.html)[0].rows[0].words, [
    "07:12 AM",
    "9999999",
    "Current",
  ]);
  // The stage can show the upload that another reference made of the commit.
  const elsewhere = await drawHistory(
    { items: [{ ...upload("p-9"), uploadId: "p-9" }] },
    shown,
  );
  assert.deepEqual(groups(elsewhere.html), groups(linked.html));
});

test("the failed upload on the stage says Current, and a newer failed upload of its commit keeps Upload failed", async () => {
  const failed = (uploadId: string, time: string) =>
    historyEntry({ sha: sha("9"), time, uploadId, uploadFailed: true });
  const { html } = await drawHistory(
    {
      items: [
        failed("p-2", "2026-12-24T13:20:00Z"),
        failed("p-1", "2026-12-24T12:12:00Z"),
      ],
    },
    { shownCommit: sha("9"), publicationId: "p-1" },
  );
  assert.deepEqual(
    groups(html).flatMap((group) => group.rows.map((row) => row.words)),
    [
      ["08:20 AM", "9999999", "Upload failed"],
      ["07:12 AM", "9999999", "Current"],
    ],
  );
});

test("the search matches a row's words and Build failed, and says when nothing matches", async () => {
  const failed = await drawHistory(
    { items: commits },
    {},
    { query: "build failed" },
  );
  assert.deepEqual(
    groups(failed.html).map((group) => group.label),
    ["Yesterday"],
  );
  const none = await drawHistory({ items: commits }, {}, { query: "zzz" });
  assert.match(none.html, /No commit matches/);
});

test("a reference with no earlier commit offers Choose another branch", async () => {
  const { html, buttons } = await drawHistory({ items: [] }, {});
  assert.match(html, /No earlier commits/);
  assert.deepEqual(
    buttons.map((button) => [button.label, button.testID]),
    [["Choose another branch", "history-choose-branch"]],
  );
});

test("History waits under its list's name, and a failed read offers Try again", async () => {
  // A screen reader hears one name for the list, while it waits and after.
  const waiting = await drawHistory(null, {});
  assert.match(waiting.html, /Loading history/);
  assert.match(waiting.html, /aria-label="History of main"/);
  const loaded = await drawHistory({ items: commits }, {});
  assert.match(loaded.html, /aria-label="History of main"/);
  const failed = await drawHistory(null, {}, { failed: true });
  assert.match(failed.html, /History couldn’t load/);
  assert.deepEqual(
    failed.buttons.map((button) => button.label),
    ["Try again"],
  );
});
