// eslint-disable-next-line @typescript-eslint/no-require-imports -- Electron runs sandboxed preloads as CommonJS.
import electron = require("electron");

import type { DesktopAuthBridge } from "./auth-bridge";

const { contextBridge, ipcRenderer } = electron;
const auth: DesktopAuthBridge = {
  deviceLabel: () => ipcRenderer.invoke("desktop-auth:device-label"),
  exchangeCode: (code, verifier) =>
    ipcRenderer.invoke("desktop-auth:exchange", code, verifier),
  accessToken: (rejected) =>
    ipcRenderer.invoke("desktop-auth:access-token", rejected),
  signOut: () => ipcRenderer.invoke("desktop-auth:sign-out"),
};

if (process.isMainFrame)
  contextBridge.exposeInMainWorld("moklyDesktopAuth", auth);
