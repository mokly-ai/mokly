import assert from "node:assert/strict";
import { test } from "node:test";

import { otherCommit, place, presenceFixture, tab } from "./fixture";

/*
 * Whose page loads belong to Follow. A place alone does not say who opened a
 * page, so the page also reports the navigation that brought the reader there.
 */

type Live = ReturnType<typeof presenceFixture>;

function maya(screenPath: string) {
  return tab("maya-1", "maya", { location: place(screenPath) });
}

/** The reader follows Maya, who reads Home as the reader does. */
function followingOnHome() {
  const live = presenceFixture();
  live.at("specs/home");
  live.open(maya("specs/home"));
  live.presence.startFollowing("maya");
  return live;
}

function moves(live: Live, screenPath: string) {
  const location = place(screenPath);
  live.hear({ type: "location", connection: "maya-1", location });
}

function screens(live: Live) {
  return live.navigations.map(({ screenPath }) => screenPath);
}

function following(live: Live) {
  return live.presence.bar().following?.id;
}

test("a page that the reader opens while the page that Follow opened loads stops Follow, and a move of the person meanwhile opens nothing", () => {
  const readers: [string, (live: Live) => void, (live: Live) => void][] = [
    ["another page", (live) => live.leaves(), (live) => live.at("specs/other")],
    [
      "Back to the page before",
      (live) => live.goesBack(),
      (live) => live.at("specs/home"),
    ],
    [
      "the page that the person opens too",
      (live) => live.leaves(),
      (live) => live.at("specs/account"),
    ],
  ];
  for (const [name, leave, arrive] of readers) {
    const live = followingOnHome();
    moves(live, "specs/pricing");
    live.loads(live.asked.at(-1));
    leave(live);
    moves(live, "specs/account");
    assert.deepEqual(screens(live), ["specs/pricing"], name);

    arrive(live);
    assert.equal(following(live), undefined, name);
    moves(live, "specs/team");
    assert.deepEqual(screens(live), ["specs/pricing"], name);
  }
});

test("the reader's own press on the screen that the person opens in the same moment stops Follow", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.presses("specs/pricing");
  assert.equal(following(live), undefined);
  moves(live, "specs/account");
  assert.deepEqual(screens(live), ["specs/pricing"]);
});

test("a page that opens its place as the reader presses Follow and then shows it keeps Follow", () => {
  const live = presenceFixture();
  live.opens(place("specs/home", otherCommit));
  live.open(maya("specs/pricing"));
  live.presence.startFollowing("maya");
  live.at("specs/home", otherCommit);
  assert.equal(following(live), "maya");

  live.loads(live.asked.at(-1));
  live.at("specs/pricing");
  assert.equal(following(live), "maya");
  moves(live, "specs/account");
  assert.deepEqual(screens(live), ["specs/pricing", "specs/account"]);
});

test("a step back to a page that Follow opened and that never showed stops Follow", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.loads(live.asked[0]);
  moves(live, "specs/account");
  live.loads(live.asked[1]);
  live.goesBack();
  live.at("specs/pricing");
  assert.equal(following(live), undefined);
});

test("a page that Follow opened and that shows another place stops Follow and opens nothing again", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.loads(live.asked[0]);
  live.at(null);
  assert.equal(following(live), undefined);
  assert.deepEqual(screens(live), ["specs/pricing"]);
});
