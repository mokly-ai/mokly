import assert from "node:assert/strict";
import { test } from "node:test";

import { shellAuth, shellPage, withWindowAsync } from "../page-window";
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

test("the desktop opens the live socket with the bearer from its bridge", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const projectId = "01994f10-0000-7000-8000-00000000d009";
  const openings: { url: string; protocols?: string | string[] }[] = [];
  let opened = () => {};
  const socketOpened = new Promise<void>((resolve) => {
    opened = resolve;
  });
  t.mock.method(
    globalThis,
    "WebSocket",
    function (url: URL, protocols?: string | string[]) {
      openings.push({ url: url.href, protocols });
      opened();
      return Object.assign(new EventTarget(), { close: () => undefined });
    },
  );
  const { liveClient } = await import("../../data/live-client");
  const { apiOrigin } = await import("../../config");
  const token = "mka_" + "b".repeat(64);
  const page = {
    location: shellPage(),
    moklyDesktopAuth: shellAuth({
      accessToken: async () => ({ ok: true, value: token }),
    }),
  };
  await withWindowAsync(page, async () => {
    const leave = liveClient.subscribe(projectId, { onState: () => undefined });
    try {
      await socketOpened;
      const expected = new URL(`/v1/live/projects/${projectId}`, apiOrigin);
      expected.protocol = expected.protocol === "https:" ? "wss:" : "ws:";
      assert.deepEqual(openings, [
        {
          url: expected.href,
          protocols: ["mokly.live.v1", "mokly.bearer." + token],
        },
      ]);
    } finally {
      leave();
    }
  });
});
