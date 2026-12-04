import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import createClient from "openapi-fetch";

import type { paths } from "../../api/generated/schema";
import { createLiveClient } from "../../data/live-client";
import { observeProjectReads } from "../../data/project-reads";

const apiOrigin = "https://api.example";

function restFixture(fetch?: (request: Request) => Promise<Response>) {
  let status = 200;
  const rest = createClient<paths>({
    baseUrl: apiOrigin,
    fetch: fetch ?? (async () => Response.json({}, { status })),
  });
  return {
    rest,
    projectReads: observeProjectReads(rest),
    readProject: (projectId: string) =>
      rest.GET("/v1/projects/{projectId}", { params: { path: { projectId } } }),
    replyWith(next: number) {
      status = next;
    },
  };
}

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

function openProjectSocket(t: TestContext, rest = restFixture()) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { projectReads, readProject } = rest;
  const sockets: EventTarget[] = [];
  const tab = new EventTarget();
  let visible = true;
  const live = createLiveClient({
    apiOrigin,
    openSocket: () => {
      const socket = Object.assign(new EventTarget(), {
        close: () => undefined,
      });
      sockets.push(socket);
      return socket;
    },
    schedule: (delay, run) => {
      const timer = setTimeout(run, delay);
      return () => clearTimeout(timer);
    },
    visible: () => visible,
    onVisibilityChange: (update) => {
      tab.addEventListener("visibilitychange", update);
      return () => tab.removeEventListener("visibilitychange", update);
    },
    projectReads,
    random: () => 0,
  });
  const leave = live.subscribe("project", { onState: () => undefined });
  t.after(leave);
  sockets[0].dispatchEvent(new Event("open"));
  return {
    sockets,
    readProject,
    refuse() {
      sockets[0].dispatchEvent(new CloseEvent("close", { code: 4403 }));
    },
    show(next: boolean) {
      visible = next;
      tab.dispatchEvent(new Event("visibilitychange"));
    },
  };
}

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
