import assert from "node:assert/strict";
import test from "node:test";

import { frameView } from "../../../tests/helpers/fake_frame.js";
import { FrameError } from "../dist/adapters/frame_error.js";
import { validHostMessage } from "../dist/probe/schema.js";

import { mounted } from "./post_message_fixture.js";

const outcome = (operation: Promise<void>) =>
  operation.then(
    () => "resolved",
    (error: unknown) => {
      if (error instanceof FrameError) return error.code;
      throw error;
    },
  );

test("usage updates and idle stops send no pick stop on an idle version 6 mount", async (t) => {
  const fake = await mounted({ status: "pending" });
  t.after(fake.mounted.dispose);
  const before = fake.posts.length;

  const updating = outcome(fake.mounted.updateUsage!(frameView.usage));
  const requests = fake.posts.slice(before).map(({ data }) => {
    const request: unknown = JSON.parse(data);
    assert.ok(validHostMessage(request, fake.sessionNonce));
    return request;
  });
  // A stop would be an extra request that this idle mount did not need.
  for (const request of requests) {
    if (request.type === "highlight" || request.type === "subscribe")
      fake.send(
        { type: "ack", requestId: request.requestId },
        fake.sessionNonce,
      );
  }
  fake.expire();
  assert.deepEqual(
    { result: await updating, sent: requests.map(({ type }) => type) },
    { result: "resolved", sent: ["highlight", "subscribe"] },
  );

  const postsAfterUpdate = fake.posts.length;
  const stopping = outcome(fake.mounted.pickElements!(false));
  fake.expire();
  assert.equal(await stopping, "resolved");
  assert.equal(fake.posts.length, postsAfterUpdate);
});

test("an authenticated Escape ends a pick before the next usage update", async (t) => {
  const fake = await mounted();
  t.after(fake.mounted.dispose);
  const events: string[] = [];
  fake.mounted.subscribe(({ type }) => events.push(type));
  fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
  const picking = fake.mounted.pickElements!(true);
  fake.send({ type: "ack", requestId: 2 }, fake.sessionNonce);
  await picking;
  fake.send({ type: "pick-end", reason: "escape" }, fake.sessionNonce);
  assert.deepEqual(events, ["pick-end"]);

  const before = fake.posts.length;
  const updating = outcome(fake.mounted.updateUsage!(frameView.usage));
  fake.send({ type: "ack", requestId: 3 }, fake.sessionNonce);
  fake.send({ type: "ack", requestId: 4 }, fake.sessionNonce);
  fake.expire();
  assert.equal(await updating, "resolved");
  assert.equal(fake.posts.length, before + 2);
});

for (const request of ["instance list", "element list"] as const) {
  test(`a marker error from an ${request} ends a pick before the next explicit stop`, async (t) => {
    const fake = await mounted();
    t.after(fake.mounted.dispose);
    const picking = fake.mounted.pickElements!(true);
    fake.send({ type: "ack", requestId: 1 }, fake.sessionNonce);
    await picking;

    const listed = assert.rejects(
      request === "instance list"
        ? fake.mounted.listInstanceBoundaries()
        : fake.mounted.listElementBoundaries!([1]),
      { code: "invalid-boundary" },
    );
    fake.send(
      { type: "error", requestId: 2, code: "invalid-boundary" },
      fake.sessionNonce,
    );
    await listed;

    const before = fake.posts.length;
    const stopping = outcome(fake.mounted.pickElements!(false));
    fake.expire();
    assert.equal(await stopping, "resolved");
    assert.equal(fake.posts.length, before);
  });
}
