import assert from "node:assert/strict";
import { test } from "node:test";

import { personColor } from "../../presence/colors";

import { place, presenceFixture, tab, view } from "./fixture";

type Live = ReturnType<typeof presenceFixture>;

function maya(screenPath: string) {
  const location = place(screenPath);
  return tab("maya-1", "maya", { location, view: view(2, screenPath) });
}

function following(live: Live) {
  return live.presence.bar().following?.id;
}

function screens(live: Live) {
  return live.navigations.map(({ screenPath }) => screenPath);
}

/** The reader on Home, where the list holds Maya on Account. */
function onHome() {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(maya("specs/account"));
  return live;
}

/** The reader follows Maya, who reads Home as the reader does. */
function followingOnHome() {
  const live = presenceFixture();
  live.at("specs/home");
  live.shows();
  live.open(maya("specs/home"));
  live.presence.startFollowing("maya");
  return live;
}

function moves(live: Live, screenPath: string) {
  const location = place(screenPath);
  live.hear({ type: "location", connection: "maya-1", location });
}

test("Follow that starts on the list of a closed socket opens nothing until the next list, and then goes to the person's place there", () => {
  const live = onHome();
  live.drop();
  live.presence.startFollowing("maya");
  assert.deepEqual(screens(live), []);
  assert.equal(following(live), "maya");
  live.open(maya("specs/pricing"));
  assert.deepEqual(screens(live), ["specs/pricing"]);
});

test("Follow that starts after the socket opens and before its first list waits for that list", () => {
  const live = onHome();
  live.drop();
  live.connect();
  live.presence.startFollowing("maya");
  assert.deepEqual(screens(live), []);
  live.hear({ type: "presence", participants: [maya("specs/pricing")] });
  assert.deepEqual(screens(live), ["specs/pricing"]);
});

test("Follow that starts on an old list keeps Stop in the bar and ends 30 seconds after a first list without the person", () => {
  const live = onHome();
  live.drop();
  live.presence.startFollowing("maya");
  live.clock.tick(60_000);
  live.open();
  live.clock.tick(29_999);
  assert.deepEqual(live.presence.bar().following, {
    id: "maya",
    name: "Maya Chen",
    color: personColor("maya"),
  });
  live.clock.tick(1);
  assert.equal(following(live), undefined);
  assert.deepEqual(screens(live), []);
});

test("Follow that starts on an old list while the page loads goes to the person once the list and the page's place are there, in any order", () => {
  const orders: [string, (live: Live) => void][] = [
    [
      "the page first",
      (live) => {
        live.at("specs/team");
        live.open(maya("specs/pricing"));
      },
    ],
    [
      "the page first, while its live screens start",
      (live) => {
        live.opens(place("specs/team"));
        live.at("specs/team");
        live.open(maya("specs/pricing"));
      },
    ],
    [
      "the list first",
      (live) => {
        live.open(maya("specs/pricing"));
        live.at("specs/team");
      },
    ],
  ];
  for (const [name, arrive] of orders) {
    const live = onHome();
    live.drop();
    live.presence.place(undefined);
    live.presence.startFollowing("maya");
    arrive(live);
    assert.equal(following(live), "maya", name);
    assert.deepEqual(screens(live), ["specs/pricing"], name);
  }
});

test("while the page that the reader opened loads, a move of the person, a change of their view and the first list after a reconnect open nothing, and the page's place stops Follow", () => {
  const events: [string, (live: Live) => void][] = [
    ["a move", (live) => moves(live, "specs/pricing")],
    [
      "a view",
      (live) =>
        live.hear({ type: "view", connection: "maya-1", view: view(3) }),
    ],
    [
      "a reconnect",
      (live) => {
        live.drop();
        live.open(maya("specs/pricing"));
      },
    ],
  ];
  for (const [name, happen] of events) {
    const live = followingOnHome();
    live.presence.place(undefined);
    happen(live);
    assert.deepEqual(screens(live), [], name);
    live.at("specs/other");
    assert.equal(following(live), undefined, name);
    assert.deepEqual(screens(live), [], name);
  }
});

test("a page that loads and shows the reader's place again keeps Follow, which then goes to the person's move", () => {
  const live = followingOnHome();
  live.presence.place(undefined);
  moves(live, "specs/pricing");
  live.at("specs/home");
  assert.equal(following(live), "maya");
  assert.deepEqual(screens(live), ["specs/pricing"]);
});

test("while the page that Follow opened loads, Follow goes to each move of the person", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.presence.place(undefined);
  moves(live, "specs/account");
  assert.deepEqual(screens(live), ["specs/pricing", "specs/account"]);
});

test("Back to the reader's earlier place while the page that Follow opened loads stops Follow", () => {
  const live = followingOnHome();
  moves(live, "specs/pricing");
  live.presence.place(undefined);
  live.at("specs/home");
  assert.equal(following(live), undefined);
});
