import assert from "node:assert/strict";
import { test } from "node:test";

import { apiOrigin, openProjectSocket, restFixture } from "./live-fixture";

test("only successful project GETs report a read", async () => {
  const { rest, projectReads, readProject, replyWith } = restFixture();
  const reads: string[] = [];
  const stop = projectReads.listen((projectId) => reads.push(projectId));
  await readProject("first");
  const path = { projectId: "second", buildId: "build" };
  await rest.GET("/v1/projects/{projectId}/builds/{buildId}", {
    params: { path },
  });
  assert.deepEqual(reads, ["first", "second"]);

  replyWith(403);
  await readProject("denied");
  replyWith(200);
  await rest.POST("/v1/projects/{projectId}/builds/{buildId}/cancel", {
    params: { path, header: { Origin: apiOrigin, "X-CSRF-Token": "fixture" } },
  });
  await rest.GET("/v1/live/projects/{projectId}", {
    params: { header: { Origin: apiOrigin }, path: { projectId: "live" } },
  });
  await rest.GET("/v1/projects/{projectId}", {
    params: { path: { projectId: "invalid" } },
    middleware: [
      {
        onRequest({ params }) {
          if (params.path) params.path.projectId = 42;
        },
      },
    ],
  });
  assert.deepEqual(reads, ["first", "second"]);

  stop();
  await readProject("after-stop");
  assert.deepEqual(reads, ["first", "second"]);
});

test("a 4403 close waits for a new read of that project after backoff", async (t) => {
  const { sockets, readProject, refuse, show } = openProjectSocket(t);
  refuse();
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 1);
  show(false);
  show(true);
  assert.equal(sockets.length, 1);
  await readProject("other");
  assert.equal(sockets.length, 1);
  await readProject("project");
  assert.equal(sockets.length, 2);

  sockets[1].dispatchEvent(new CloseEvent("close", { code: 1006 }));
  t.mock.timers.tick(1_000);
  assert.equal(sockets.length, 2);
  await readProject("project");
  assert.equal(sockets.length, 3);
});

test("a read sent before a 4403 close cannot release its retry wait", async (t) => {
  const sent = Promise.withResolvers<void>();
  const response = Promise.withResolvers<Response>();
  let holdResponse = true;
  const rest = restFixture(async () => {
    if (!holdResponse) return Response.json({});
    holdResponse = false;
    sent.resolve();
    return response.promise;
  });
  const { sockets, readProject, refuse } = openProjectSocket(t, rest);
  const earlierRead = readProject("project");
  await sent.promise;
  refuse();
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 1);

  response.resolve(Response.json({}));
  await earlierRead;
  assert.equal(sockets.length, 1);
  await readProject("project");
  assert.equal(sockets.length, 2);
});

test("a project read during backoff waits for the timer", async (t) => {
  const { sockets, readProject, refuse, show } = openProjectSocket(t);
  refuse();
  await readProject("project");
  assert.equal(sockets.length, 1);
  show(false);
  t.mock.timers.tick(499);
  show(true);
  assert.equal(sockets.length, 1);
  t.mock.timers.tick(1);
  assert.equal(sockets.length, 2);
});

test("a hidden tab keeps its project read and waits for visibility to open", async (t) => {
  const { sockets, readProject, refuse, show } = openProjectSocket(t);
  refuse();
  show(false);
  t.mock.timers.tick(500);
  await readProject("project");
  assert.equal(sockets.length, 1);
  show(true);
  assert.equal(sockets.length, 2);
});
