import assert from "node:assert/strict";
import { test } from "node:test";

import { heldCommentThreads } from "../../data/held-comment-threads";

import { comment, thread } from "./comment-fixtures";

const at = (id: string, createdAt: string) =>
  thread({ id, comments: [comment({ createdAt })] });

test("threads show newest first, with ties by descending ID", () => {
  const held = heldCommentThreads();
  held.startList()([
    at("a", "2026-12-22T09:00:00Z"),
    at("c", "2026-12-22T09:00:00Z"),
    at("b", "2026-12-22T10:00:00Z"),
  ]);
  assert.deepEqual(
    held.threads().map(({ id }) => id),
    ["b", "c", "a"],
  );
});

test("a late answer never takes a thread back to an older version", () => {
  const held = heldCommentThreads();
  const take = held.startList();
  held.put(thread({ version: 3, state: "resolved" }));
  take([thread({ version: 2 })]);
  held.put(thread({ version: 1 }));
  assert.deepEqual(
    held.threads().map(({ version, state }) => [version, state]),
    [[3, "resolved"]],
  );
});

test("a list drops the threads that it does not hold, except one that arrived during its read", () => {
  const held = heldCommentThreads();
  held.put(thread({ id: "gone" }));
  const take = held.startList();
  held.put(thread({ id: "new" }));
  take([thread({ id: "listed" })]);
  assert.deepEqual(
    held.threads().map(({ id }) => id),
    ["new", "listed"],
  );
});

test("a deleted thread stays away from an answer that still holds it", () => {
  const held = heldCommentThreads();
  held.put(thread());
  const take = held.startList();
  held.remove("thread-1");
  take([thread()]);
  held.put(thread());
  assert.deepEqual(held.threads(), []);
});

test("a new comment joins its thread, and an edit replaces its older form only", () => {
  const held = heldCommentThreads();
  held.put(thread());
  held.startComment("thread-1")(comment({ id: "comment-2" }));
  held.startComment("thread-1")(comment({ version: 2, body: "Edited" }));
  held.startComment("thread-1")(comment({ version: 1, body: "Older" }));
  held.startComment("elsewhere")(comment());
  assert.deepEqual(
    held.threads().map(({ comments }) => comments.map(({ body }) => body)),
    [["Edited", "Could it fill the width?"]],
  );
});

test("threads that started in one millisecond keep the order of their whole time", () => {
  const held = heldCommentThreads();
  held.startList()([
    at("a", "2026-12-22T09:00:00.1239Z"),
    at("b", "2026-12-22T09:00:00.1231Z"),
    at("c", "2026-12-22T09:00:00.12Z"),
  ]);
  assert.deepEqual(
    held.threads().map(({ id }) => id),
    ["a", "b", "c"],
  );
});

const bodies = (held: ReturnType<typeof heldCommentThreads>) =>
  held.threads().map(({ comments }) => comments.map(({ body }) => body));
const saved = comment({ version: 2, body: "Saved" });
const reply = comment({ id: "comment-2", body: "A reply" });

test("a read that started before a confirmed write keeps the write", () => {
  const held = heldCommentThreads();
  held.put(thread());
  const takeList = held.startList();
  const takeThread = held.startThread();
  held.startComment("thread-1")(saved);
  held.startComment("thread-1")(reply);
  takeList([thread()]);
  assert.deepEqual(bodies(held), [["Saved", "A reply"]]);
  takeThread(thread());
  assert.deepEqual(bodies(held), [["Saved", "A reply"]]);
});

test("a read that started after a confirmed write decides alone, also on a reply that is gone by then", () => {
  const held = heldCommentThreads();
  held.put(thread());
  held.startComment("thread-1")(saved);
  held.startComment("thread-1")(reply);
  held.startThread()(thread({ version: 4, comments: [saved] }));
  assert.deepEqual(bodies(held), [["Saved"]]);
});

test("a late older read never brings back a reply that a newer thread lacks", () => {
  const held = heldCommentThreads();
  held.put(thread());
  const late = held.startThread();
  held.startComment("thread-1")(reply);
  held.startThread()(thread({ version: 3 }));
  late(thread({ version: 2, comments: [comment(), reply] }));
  assert.deepEqual(bodies(held), [["Could it fill the width?"]]);
});

test("a write that answers after a newer read never brings back a reply that the read lacks", () => {
  const held = heldCommentThreads();
  held.put(thread());
  const takeReply = held.startComment("thread-1");
  const takeEdit = held.startComment("thread-1");
  held.startThread()(thread({ version: 3 }));
  takeReply(reply);
  takeEdit(saved);
  assert.deepEqual(bodies(held), [["Saved"]]);
  held.startComment("thread-1")(reply);
  assert.deepEqual(bodies(held), [["Saved", "A reply"]]);
});
