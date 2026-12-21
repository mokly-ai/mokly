// eslint-disable-next-line @typescript-eslint/no-require-imports -- Electron runs sandboxed preloads as CommonJS.
import electron = require("electron");

import type { TabStripBridge } from "./tab-strip-bridge";

const { contextBridge, ipcRenderer } = electron;
const bridge: TabStripBridge = {
  onState: (listener) => {
    ipcRenderer.on("tab-strip:state", (_event, state) => listener(state));
  },
  select: (id) => ipcRenderer.send("tab-strip:select", id),
  close: (id) => ipcRenderer.send("tab-strip:close", id),
  open: () => ipcRenderer.send("tab-strip:open"),
};

contextBridge.exposeInMainWorld("moklyTabStrip", bridge);
