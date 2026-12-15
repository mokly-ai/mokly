import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setImmediate as nextTurn } from "node:timers/promises";

import { shellAuth, shellPage, withWindowAsync } from "../page-window";

function recordSockets(t: TestContext) {
  const openings: {
    socket: EventTarget;
    protocols?: string | string[];
  }[] = [];
  t.mock.method(
    globalThis,
    "WebSocket",
    function (_url: URL, protocols?: string | string[]) {
      const socket = Object.assign(new EventTarget(), {
        close: () => undefined,
      });
      openings.push({ socket, protocols });
      return socket;
    },
  );
  return openings;
}

test("desktop presence reopens after an access close and a fresh project read", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const projectId = "01994f10-0000-7000-8000-00000000d010";
  const oldToken = "mka_" + "a".repeat(64);
  const newToken = "mka_" + "b".repeat(64);
  let token = oldToken;
  const requests: Request[] = [];
  const replies = Array.from({ length: 5 }, () =>
    Promise.withResolvers<Response>(),
  );
  t.mock.method(globalThis, "fetch", (request: Request) => {
    requests.push(request);
    return replies[requests.length - 1].promise;
  });
  const openings = recordSockets(t);
  const { liveClient } = await import("../../data/live-client");
  const { getProject } = await import("../../data/projects");
  const page = {
    location: shellPage(),
    moklyDesktopAuth: shellAuth({
      accessToken: async () => ({ ok: true, value: token }),
    }),
  };
  await withWindowAsync(page, async () => {
    const leave = liveClient.subscribe(projectId, { onPresence: () => {} });
    try {
      await nextTurn();
      assert.equal(openings.length, 1);
      assert.deepEqual(openings[0].protocols, [
        "mokly.live.v1",
        "mokly.bearer." + oldToken,
      ]);
      openings[0].socket.dispatchEvent(new Event("open"));

      token = newToken;
      openings[0].socket.dispatchEvent(new CloseEvent("close", { code: 4403 }));
      t.mock.timers.tick(500);
      await nextTurn();
      assert.equal(openings.length, 1);
      assert.deepEqual(
        requests.map((request) => ({
          path: new URL(request.url).pathname,
          authorization: request.headers.get("Authorization"),
        })),
        [
          {
            path: "/v1/projects/" + projectId,
            authorization: "Bearer " + newToken,
          },
        ],
      );

      replies[0].resolve(Response.json({}, { status: 503 }));
      await nextTurn();
      assert.equal(openings.length, 1);
      t.mock.timers.tick(1_000);
      await nextTurn();
      assert.equal(requests.length, 2);
      assert.equal(openings.length, 1);

      replies[1].resolve(Response.json({ id: projectId }));
      await nextTurn();
      assert.equal(openings.length, 2);
      assert.deepEqual(openings[1].protocols, [
        "mokly.live.v1",
        "mokly.bearer." + newToken,
      ]);

      openings[1].socket.dispatchEvent(new Event("open"));
      openings[1].socket.dispatchEvent(new CloseEvent("close", { code: 4403 }));
      t.mock.timers.tick(500);
      await nextTurn();
      assert.equal(requests.length, 3);
      const concurrentRead = getProject(projectId);
      await nextTurn();
      assert.equal(requests.length, 4);
      replies[2].resolve(Response.json({}, { status: 503 }));
      await nextTurn();
      replies[3].resolve(Response.json({ id: projectId }));
      await concurrentRead;
      t.mock.timers.tick(1_000);
      await nextTurn();
      assert.equal(openings.length, 3);
      assert.equal(requests.length, 4);

      openings[2].socket.dispatchEvent(new Event("open"));
      openings[2].socket.dispatchEvent(new CloseEvent("close", { code: 4403 }));
      t.mock.timers.tick(500);
      await nextTurn();
      assert.equal(requests.length, 5);
      replies[4].resolve(Response.json({}, { status: 403 }));
      await nextTurn();
      t.mock.timers.tick(30_000);
      await nextTurn();
      assert.equal(requests.length, 5);
      assert.equal(openings.length, 3);
    } finally {
      leave();
    }
  });
});

test("leaving a desktop project keeps a canceled socket attempt silent", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const openings = recordSockets(t);
  const token = Promise.withResolvers<string | null>();
  const { liveClient } = await import("../../data/live-client");
  const page = {
    location: shellPage(),
    moklyDesktopAuth: shellAuth({
      accessToken: async () => ({ ok: true, value: await token.promise }),
    }),
  };
  await withWindowAsync(page, async () => {
    let failures = 0;
    const projectId = "01994f10-0000-7000-8000-00000000d012";
    const leave = liveClient.subscribe(projectId, { onFailedOpen: () => {} });
    leave();
    const leaveReplacement = liveClient.subscribe(projectId, {
      onFailedOpen: () => {
        failures += 1;
      },
    });
    try {
      token.resolve("mka_" + "d".repeat(64));
      await nextTurn();
      assert.equal(openings.length, 0);
      assert.equal(failures, 0);
    } finally {
      leaveReplacement();
    }
  });
});

test("presence hears that the desktop credential could not open a socket", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const openings = recordSockets(t);
  let token: string | null = "mka_" + "c".repeat(64);
  const { liveClient } = await import("../../data/live-client");
  const page = {
    location: shellPage(),
    moklyDesktopAuth: shellAuth({
      accessToken: async () => ({ ok: true, value: token }),
    }),
  };
  await withWindowAsync(page, async () => {
    let failures = 0;
    const leave = liveClient.subscribe("01994f10-0000-7000-8000-00000000d011", {
      onFailedOpen: () => {
        failures += 1;
      },
    });
    try {
      await nextTurn();
      assert.equal(openings.length, 1);
      openings[0].socket.dispatchEvent(new Event("open"));

      token = null;
      openings[0].socket.dispatchEvent(new CloseEvent("close", { code: 1001 }));
      t.mock.timers.tick(500);
      await nextTurn();
      assert.equal(openings.length, 1);
      assert.equal(failures, 1);
    } finally {
      leave();
    }
  });
});
