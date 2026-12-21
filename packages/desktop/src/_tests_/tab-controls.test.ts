import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";

import type { IpcMain, IpcMainEvent, WebContents } from "electron";

import {
  installTabNumbers,
  installTabStripIpc,
  tabNumber,
} from "../tab-controls.js";

const page = (path: string) => "mokly-app://desktop" + path;

test("Command or Control and a digit select a tab on each platform", () => {
  const key = (key: string, modifiers: Partial<Record<string, boolean>>) => ({
    type: "keyDown",
    key,
    meta: false,
    control: false,
    alt: false,
    shift: false,
    ...modifiers,
  });
  assert.equal(tabNumber(key("3", { meta: true }), "darwin"), 3);
  assert.equal(tabNumber(key("3", { control: true }), "darwin"), undefined);
  assert.equal(tabNumber(key("9", { control: true }), "linux"), 9);
  assert.equal(tabNumber(key("9", { meta: true }), "linux"), undefined);
  for (const input of [
    key("0", { control: true }),
    key("1", { control: true, shift: true }),
    key("1", { control: true, alt: true }),
    { ...key("1", { control: true }), type: "keyUp" },
  ])
    assert.equal(tabNumber(input, "linux"), undefined);
  const contents = new EventEmitter();
  const selected: number[] = [];
  installTabNumbers(
    contents as unknown as Pick<WebContents, "on">,
    { selectNumber: (number) => selected.push(number) },
    "linux",
  );
  let prevented = 0;
  const event = { preventDefault: () => prevented++ };
  contents.emit("before-input-event", event, key("2", { control: true }));
  contents.emit("before-input-event", event, key("a", { control: true }));
  assert.deepEqual(selected, [2]);
  assert.equal(prevented, 1);
});

test("only the current window's strip page sends tab commands", () => {
  const ipc = new EventEmitter();
  const calls: string[] = [];
  const window = {
    strip: { id: 7 },
    tabs: {
      select: (id: number) => calls.push(`select ${id}`),
      close: (id: number) => calls.push(`close ${id}`),
      open: (url?: string) => {
        calls.push(`open ${url}`);
        return undefined as never;
      },
    },
  };
  let current: typeof window | undefined = window;
  installTabStripIpc(
    ipc as unknown as Pick<IpcMain, "on">,
    () => current,
    page("/dashboard"),
  );
  const from = (id: number) => ({ sender: { id } }) as IpcMainEvent;
  ipc.emit("tab-strip:select", from(7), 3);
  ipc.emit("tab-strip:close", from(7), 4);
  ipc.emit("tab-strip:open", from(7));
  ipc.emit("tab-strip:select", from(8), 3);
  ipc.emit("tab-strip:close", from(7), "4");
  current = undefined;
  ipc.emit("tab-strip:open", from(7));
  assert.deepEqual(calls, [
    "select 3",
    "close 4",
    `open ${page("/dashboard")}`,
  ]);
});
