import assert from "node:assert/strict";
import { test } from "node:test";
import type { TestContext } from "node:test";

import type { LiveNotice, PresenceMessage } from "../../api/types";
import { createLiveClient } from "../../data/live-client";

/** A socket that keeps what the client sends on it. */
class Socket extends EventTarget {
  frames: string[] = [];

  send(data: string) {
    this.frames.push(data);
  }

  close() {
    this.dispatchEvent(Object.assign(new Event("close"), { code: 1000 }));
  }

  message(data: unknown) {
    this.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(data) }),
    );
  }
}

function client(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const sockets: Socket[] = [];
  const live = createLiveClient({
    apiOrigin: "https://api.example",
    openSocket: () => {
      const socket = new Socket();
      sockets.push(socket);
      return socket;
    },
    schedule: (delay, run) => {
      const timer = setTimeout(run, delay);
      return () => clearTimeout(timer);
    },
    visible: () => true,
    onVisibilityChange: () => () => undefined,
    // These cases read no project after a refused socket.
    projectReads: { listen: () => () => undefined, sent: () => 0 },
    random: () => 0.5,
  });
  return { live, sockets };
}

const cursor = {
  type: "cursor",
  cursor: null,
} as const;

test("a client event goes on the project's open socket, and nowhere while no socket is open", (t) => {
  const { live, sockets } = client(t);
  t.after(live.subscribe("project", { onPresence: () => undefined }));
  assert.equal(sockets.length, 1);
  assert.equal(live.send("project", cursor), false);
  sockets[0]?.dispatchEvent(new Event("open"));
  assert.equal(live.send("project", cursor), true);
  assert.equal(live.send("other", cursor), false);
  assert.deepEqual(sockets[0]?.frames, [JSON.stringify(cursor)]);
  sockets[0]?.close();
  assert.equal(live.send("project", cursor), false);
  assert.equal(sockets[0]?.frames.length, 1);
});

test("presence messages reach presence subscribers, and notices and resync keep their own", (t) => {
  const { live, sockets } = client(t);
  const presence: PresenceMessage[] = [];
  const notices: LiveNotice[] = [];
  let resyncs = 0;
  t.after(
    live.subscribe("project", {
      onPresence: (message) => presence.push(message),
    }),
  );
  t.after(
    live.subscribe("project", {
      kinds: ["build"],
      onNotice: (notice) => notices.push(notice),
      onResync: () => (resyncs += 1),
    }),
  );
  const socket = sockets[0];
  socket?.dispatchEvent(new Event("open"));
  const leave = { type: "leave", connection: "tab-1" };
  const notice = { type: "notice", kind: "build", id: "build-1", sequence: 3 };
  socket?.message(leave);
  socket?.message(notice);
  socket?.message({ type: "cursor", connection: "tab-1", cursor: 4 });
  socket?.message({ type: "resync" });
  assert.deepEqual(presence, [leave]);
  assert.deepEqual(notices, [notice]);
  assert.equal(resyncs, 2);
});

test("each socket that closes before it opens is heard once, and a socket that opened is not", (t) => {
  const { live, sockets } = client(t);
  let failed = 0;
  t.after(
    live.subscribe("project", {
      onFailedOpen: () => (failed += 1),
    }),
  );
  sockets[0]?.dispatchEvent(new Event("error"));
  sockets[0]?.close();
  assert.equal(failed, 1);
  t.mock.timers.tick(500);
  sockets[1]?.close();
  assert.equal(failed, 2);
  t.mock.timers.tick(1_000);
  sockets[2]?.dispatchEvent(new Event("open"));
  sockets[2]?.close();
  assert.deepEqual([failed, sockets.length], [2, 3]);
});
