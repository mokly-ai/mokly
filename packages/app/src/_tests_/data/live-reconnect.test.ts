import assert from "node:assert/strict";
import { test } from "node:test";

import { openProjectSocket, restFixture } from "./live-fixture";

test("a replacement subscriber stays in the read wait while its build read fails", async (t) => {
  const rest = restFixture();
  const { leave, refuse, sockets, subscribe } = openProjectSocket(t, rest);
  refuse();
  leave();
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 1);

  const leaveReplacement = subscribe();
  rest.replyWith(404);
  const denied = await rest.readBuild("replacement");
  assert.equal(denied.response.status, 404);
  assert.equal(sockets.length, 1);

  leaveReplacement();
  rest.replyWith(200);
  await rest.readBuild("replacement");
  assert.equal(sockets.length, 1);
  subscribe();
  assert.equal(sockets.length, 2);
});

test("leaving during a permitted upgrade requires a fresh read on return", async (t) => {
  const { leave, readProject, refuse, sockets, subscribe } =
    openProjectSocket(t);
  refuse();
  await readProject("project");
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 2);

  leave();
  assert.equal(sockets[1].closes, 1);
  subscribe();
  t.mock.timers.tick(1_000);
  assert.equal(sockets.length, 2);
  await readProject("project");
  assert.equal(sockets.length, 3);
});

test("leaving a healthy project releases its state and a new subscriber opens at once", (t) => {
  const rest = restFixture();
  const listen = t.mock.method(rest.projectReads, "listen");
  const { leave, sockets, subscribe } = openProjectSocket(t, rest);
  leave();
  assert.equal(sockets[0].closes, 1);

  subscribe();
  assert.equal(sockets.length, 2);
  assert.equal(listen.mock.callCount(), 2);
});

test("canceling a hidden upgrade requires a read sent after the close", async (t) => {
  const sent = Promise.withResolvers<void>();
  const response = Promise.withResolvers<Response>();
  let holdRead = false;
  const rest = restFixture(async () => {
    if (!holdRead) return Response.json({});
    holdRead = false;
    sent.resolve();
    return response.promise;
  });
  const { readProject, refuse, show, sockets } = openProjectSocket(t, rest);
  refuse();
  await readProject("project");
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 2);

  show(false);
  holdRead = true;
  const fallbackRead = rest.readBuild("fallback");
  await sent.promise;
  t.mock.timers.tick(30_000);
  assert.equal(sockets[1].closes, 1);
  show(true);
  assert.equal(sockets.length, 2);

  response.resolve(Response.json({}));
  await fallbackRead;
  t.mock.timers.tick(1_000);
  assert.equal(sockets.length, 2);
  await readProject("project");
  assert.equal(sockets.length, 3);
});

test("canceled upgrades count toward the five failed opens across subscriptions", async (t) => {
  const project = openProjectSocket(t);
  const { sockets, subscribe, readProject } = project;
  let leave = project.leave;
  sockets[0].dispatchEvent(new CloseEvent("close", { code: 1006 }));
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 2);

  for (const delay of [1_000, 2_000, 4_000, 8_000]) {
    const count: number = sockets.length;
    leave();
    assert.equal(sockets[count - 1].closes, 1);
    t.mock.timers.tick(delay - 1);
    leave = subscribe();
    assert.equal(sockets.length, count);
    t.mock.timers.tick(1);
    assert.equal(sockets.length, count + 1);
  }

  leave();
  subscribe();
  t.mock.timers.tick(15_000);
  assert.equal(sockets.length, 6);
  await readProject("project");
  assert.equal(sockets.length, 7);
});
