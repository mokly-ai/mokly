import assert from "node:assert/strict";
import { test } from "node:test";

import { presenceFixture, tab } from "./fixture";

type Live = ReturnType<typeof presenceFixture>;

function order(live: Live): string[] {
  return live.presence.bar().people.map(({ id }) => id);
}

/** Maya arrived first, then Sam. */
function mayaThenSam(): Live {
  const live = presenceFixture();
  live.at();
  live.open(tab("maya-1", "maya"), tab("sam-1", "sam"));
  assert.deepEqual(order(live), ["maya", "sam"]);
  return live;
}

test("a person keeps their place in the bar when the first of their two tabs closes", () => {
  const live = mayaThenSam();
  live.hear({ type: "join", participant: tab("maya-2", "maya") });
  live.hear({ type: "leave", connection: "maya-1" });
  assert.deepEqual(order(live), ["maya", "sam"]);
});

test("a new list in another order keeps each person's place, and a person new to it arrives at the end", () => {
  const live = mayaThenSam();
  live.hear({
    type: "presence",
    participants: [
      tab("noor-1", "noor"),
      tab("sam-1", "sam"),
      tab("maya-1", "maya"),
    ],
  });
  assert.deepEqual(order(live), ["maya", "sam", "noor"]);
});

test("a person keeps their place through a reconnect that leaves before it joins, and through a first list that misses them", () => {
  const reconnect = mayaThenSam();
  reconnect.hear({ type: "leave", connection: "maya-1" });
  assert.deepEqual(order(reconnect), ["sam"], "the bar shows no absent person");
  reconnect.clock.tick(500);
  reconnect.hear({ type: "join", participant: tab("maya-2", "maya") });
  assert.deepEqual(order(reconnect), ["maya", "sam"], "a reconnect");

  const missed = mayaThenSam();
  missed.drop();
  missed.open(tab("sam-1", "sam"));
  assert.deepEqual(order(missed), ["sam"]);
  missed.clock.tick(29_999);
  missed.hear({ type: "join", participant: tab("maya-1", "maya") });
  assert.deepEqual(order(missed), ["maya", "sam"], "a list that missed her");
});

test("a person whose tabs stay away for 30 seconds arrives again at the end", () => {
  const live = mayaThenSam();
  live.hear({ type: "leave", connection: "maya-1" });
  live.clock.tick(30_000);
  live.hear({ type: "join", participant: tab("maya-2", "maya") });
  assert.deepEqual(order(live), ["sam", "maya"]);
});
