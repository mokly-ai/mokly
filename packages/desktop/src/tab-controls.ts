import type { Input, IpcMain, IpcMainEvent, WebContents } from "electron";

import type { Tabs } from "./tabs.js";

/** The window whose strip may send tab commands. */
export interface ControlledWindow {
  readonly strip: Pick<WebContents, "id">;
  readonly tabs: Pick<Tabs, "select" | "close" | "open">;
}

/** Take tab commands only from the current window's strip page. */
export function installTabStripIpc(
  ipc: Pick<IpcMain, "on">,
  current: () => ControlledWindow | undefined,
  newTab: string,
): void {
  const target = (event: IpcMainEvent) => {
    const window = current();
    return window && event.sender.id === window.strip.id ? window : undefined;
  };
  ipc.on("tab-strip:select", (event, id: unknown) => {
    if (Number.isSafeInteger(id)) target(event)?.tabs.select(id as number);
  });
  ipc.on("tab-strip:close", (event, id: unknown) => {
    if (Number.isSafeInteger(id)) target(event)?.tabs.close(id as number);
  });
  ipc.on("tab-strip:open", (event) => {
    target(event)?.tabs.open(newTab);
  });
}

/**
 * The tab that Command+1 to Command+9 select on macOS, and Control+1 to
 * Control+9 elsewhere, as in a browser.
 */
export function tabNumber(
  input: Pick<Input, "type" | "key" | "meta" | "control" | "alt" | "shift">,
  platform: NodeJS.Platform,
): number | undefined {
  const mac = platform === "darwin";
  if (
    input.type !== "keyDown" ||
    input.alt ||
    input.shift ||
    (mac ? !input.meta || input.control : !input.control || input.meta) ||
    !/^[1-9]$/.test(input.key)
  )
    return undefined;
  return Number(input.key);
}

/** Select a tab by number from any renderer of the window. */
export function installTabNumbers(
  contents: Pick<WebContents, "on">,
  tabs: Pick<Tabs, "selectNumber">,
  platform: NodeJS.Platform,
): void {
  contents.on("before-input-event", (event, input) => {
    const number = tabNumber(input, platform);
    if (number === undefined) return;
    event.preventDefault();
    tabs.selectNumber(number);
  });
}
