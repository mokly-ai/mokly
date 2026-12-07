import assert from "node:assert/strict";
import { test } from "node:test";

import { build } from "../viewer/build-fixtures";

test("the shared build read reopens the app's refused live socket", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const record = build();
  t.mock.method(globalThis, "fetch", async () => Response.json(record));
  const sockets: EventTarget[] = [];
  t.mock.method(globalThis, "WebSocket", function () {
    const socket = Object.assign(new EventTarget(), { close: () => undefined });
    sockets.push(socket);
    return socket;
  });

  const { liveClient } = await import("../../data/live-client");
  const { getBuild } = await import("../../data/builds");
  const leave = liveClient.subscribe(record.projectId, {
    onState: () => undefined,
  });
  t.after(leave);
  assert.equal(sockets.length, 1);
  sockets[0].dispatchEvent(new Event("open"));
  sockets[0].dispatchEvent(new CloseEvent("close", { code: 4403 }));
  t.mock.timers.tick(500);
  assert.equal(sockets.length, 1);

  await getBuild(record.projectId, record.id);
  assert.equal(sockets.length, 2);
});
