import assert from "node:assert/strict";
import { test } from "node:test";

import { PEOPLE_COLORS } from "@mokly/ui/palette";

import type { PullRequest } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { personColor, personColors } from "../../presence/colors";
import {
  placeLabel,
  readerLocation,
  shownReference,
} from "../../presence/place";
import { publication, pullRequest } from "../viewer/fixtures";

import { commit, otherCommit, place } from "./fixture";

const page = {
  commit,
  branch: "feature/checkout",
  pullRequest: null,
  selection: { screen: "specs/home", viewport: "mobile", scheme: "dark" },
} as const;

test("the reader's place names the bar's reference, and a long path goes as catalogue home", () => {
  assert.deepEqual(readerLocation({ ...page, pullRequest: 7 }), {
    commit,
    branch: "feature/checkout",
    pullRequest: 7,
    screenPath: "specs/home",
    viewport: "mobile",
    colorScheme: "dark",
  });
  const long = "specs/" + "a".repeat(251);
  assert.equal(
    readerLocation({ ...page, selection: { ...page.selection, screen: long } })
      ?.screenPath,
    null,
  );
  assert.equal(
    readerLocation({
      ...page,
      selection: { ...page.selection, screen: long.slice(0, 256) },
    })?.screenPath,
    long.slice(0, 256),
  );
  assert.equal(readerLocation(null), null);
});

test("a place names the address's reference when another reference uploaded the publication", () => {
  const uploaded = publication({
    branch: "feature",
    pullRequest: { ...pullRequest(), number: 42 },
  });
  const names = (ref?: PublicationRef, addressed?: PullRequest) =>
    shownReference(uploaded, ref, addressed);
  const own = { branch: "feature", pullRequest: 42 };
  assert.deepEqual(names(), own);
  assert.deepEqual(names({ kind: "branch", name: "feature" }), {
    branch: "feature",
    pullRequest: null,
  });
  assert.deepEqual(names({ kind: "branch", name: "main" }), {
    branch: "main",
    pullRequest: null,
  });
  assert.deepEqual(
    names(
      { kind: "pull-request", number: 4 },
      pullRequest({ branch: "copy", number: 4 }),
    ),
    { branch: "copy", pullRequest: 4 },
  );
});

test("a page whose branch the contract cannot carry sends no place", () => {
  for (const branch of [null, "", "a\u0007b", "é".repeat(128)])
    assert.equal(readerLocation({ ...page, branch }), null, String(branch));
  assert.equal(
    readerLocation({ ...page, branch: "é".repeat(127) })?.branch,
    "é".repeat(127),
  );
});

test("a place reads as its screen's title, with the person's reference after it when it is not the reader's", () => {
  const titles = new Map([["specs/home", "Home"]]);
  const reader = place("specs/pricing");
  assert.equal(placeLabel(place("specs/home"), reader, titles), "Home");
  assert.equal(
    placeLabel(
      place("specs/home", otherCommit, { pullRequest: 1 }),
      reader,
      titles,
    ),
    "Home · #1",
  );
  assert.equal(
    placeLabel(
      place("specs/new", otherCommit, { branch: "calummoore/sydney-v2" }),
      reader,
      titles,
    ),
    "specs/new · sydney-v2",
  );
  assert.equal(placeLabel(place(null), reader, titles), "Catalogue");
  assert.equal(
    placeLabel(place("specs/home"), null, titles),
    "Home · checkout",
  );
  assert.equal(
    placeLabel(
      place("specs/home", otherCommit, { pullRequest: 1 }),
      place("specs/home", commit, { pullRequest: 1 }),
      titles,
    ),
    "Home",
  );
});

test("a person's colour comes from a hash of their user ID, in the viewer's order of the eight people colours", () => {
  assert.deepEqual(personColors, PEOPLE_COLORS);
  // The published FNV-1a vectors are 0x811c9dc5 for "", 0xe40c292c for "a"
  // and 0xbf9cf968 for "foobar". MurmurHash3's finalizer makes them
  // 0xab3e7c0b, 0x1a80b1b3 and 0x0c0da6dc, by a separate implementation, and
  // a colour is the top three bits.
  assert.deepEqual(["", "a", "foobar"].map(personColor), [5, 0, 0]);
  const seen = new Map<number, number>();
  for (let index = 0; index < 64; index += 1) {
    const user = `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
    const color = personColor(user);
    seen.set(color, (seen.get(color) ?? 0) + 1);
  }
  assert.equal(seen.size, 8);
  assert.ok(Math.max(...seen.values()) <= 16, JSON.stringify([...seen]));
});
