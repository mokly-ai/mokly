import assert from "node:assert/strict";
import { test } from "node:test";

import { otherCommit, place, presenceFixture, tab, view } from "./fixture";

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

test("a page that still shows the reader's place on the entry of another navigation waits for the new place", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.keeps(live.asked[0]);
  assert.equal(following(live), "maya");
  live.at("specs/pricing");
  assert.equal(following(live), "maya");

  moves(live, "specs/account");
  live.keeps();
  assert.equal(following(live), "maya");
  live.at("specs/other");
  assert.equal(following(live), undefined, "the reader's own entry");
});

test("the reader's own page that shows its place only after the person moved stops Follow", () => {
  const live = followingOnHome();
  live.keeps();
  assert.equal(following(live), "maya");
  moves(live, "specs/pricing");
  live.presence.place(
    { kind: "ready", place: place("specs/other") },
    "reader-1",
  );
  assert.equal(following(live), undefined);
});

test("a page that Follow opened and whose live screens start is not opened again", () => {
  const live = followingOnHome();
  const location = place("specs/pricing", otherCommit);
  live.hear({ type: "location", connection: "maya-1", location });
  live.loads(live.asked[0]);
  live.opens(location);
  live.hear({ type: "view", connection: "maya-1", view: view(3) });
  assert.deepEqual(screens(live), ["specs/pricing"]);
  live.at("specs/pricing", otherCommit);
  assert.equal(following(live), "maya");
});

test("a page that Follow opened and that shows after the person left keeps Follow waiting for them", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.loads(live.asked[0]);
  live.hear({ type: "leave", connection: "maya-1" });
  live.at("specs/pricing");
  assert.equal(following(live), "maya");
});

test("a page of the reader's own that settled at their place keeps Follow when it loads again", () => {
  const live = followingOnHome();
  live.leaves();
  live.at("specs/home");
  moves(live, "specs/pricing");
  live.loads();
  live.at("specs/home");
  assert.equal(following(live), "maya");
});

test("a page that the reader opens after Follow started on a page that loads stops Follow", () => {
  const live = presenceFixture();
  live.open(maya("specs/home"));
  live.drop();
  live.presence.startFollowing("maya");
  live.leaves();
  live.at("specs/other");
  assert.equal(following(live), undefined);
});

test("a page that Follow opened and that starts the live screens of another place stops Follow", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.loads(live.asked[0]);
  live.opens(place("specs/pricing", otherCommit));
  assert.equal(following(live), undefined);
});

test("a step back that closes a panel over the same place keeps Follow while its next move waits", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.at("specs/pricing");
  moves(live, "specs/home");
  live.at("specs/home");
  moves(live, "specs/account");
  live.keeps();
  assert.equal(following(live), "maya");
  live.at("specs/account");
  assert.equal(following(live), "maya", "the waiting move goes on");
});

test("Back and then Forward to a page that Follow opened, while both load, is the reader's own move", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.loads(live.asked[0]);
  live.goesBack();
  live.loads(live.asked[0]);
  moves(live, "specs/account");
  assert.deepEqual(screens(live), ["specs/pricing"]);
  live.at("specs/pricing");
  assert.equal(following(live), undefined);
});

test("a newer commit that the reader opens at the same address stops Follow, also while a move of Follow waits", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.presence.place(
    { kind: "ready", place: place("specs/home", otherCommit) },
    "reader-0",
  );
  assert.equal(following(live), undefined);
});

test("a page that comes to the person's own place at the same address keeps Follow", () => {
  const live = followingOnHome();
  const location = place("specs/home", otherCommit);
  live.hear({ type: "location", connection: "maya-1", location });
  live.presence.place({ kind: "ready", place: location }, "reader-0");
  assert.equal(following(live), "maya");
});
