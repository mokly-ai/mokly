// eslint-disable-next-line @typescript-eslint/no-require-imports -- Electron runs sandboxed preloads as CommonJS.
import electron = require("electron");

import type { DesktopAuthBridge } from "./auth-bridge";
import type { DesktopLocalBridge, HostState } from "./local-bridge";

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

const address = process.isMainFrame ? URL.parse(location.href) : null;
if (
  address?.protocol === "mokly-app:" &&
  address.host === "desktop" &&
  !address.username &&
  !address.password
) {
  const local: DesktopLocalBridge = {
    repositories: () => ipcRenderer.invoke("desktop-local:repositories"),
    chooseFolder: () => ipcRenderer.invoke("desktop-local:choose-folder"),
    readFolder: (folder) =>
      ipcRenderer.invoke("desktop-local:read-folder", folder),
    addRepository: (folder, configPath) =>
      ipcRenderer.invoke("desktop-local:add-repository", folder, configPath),
    open: (checkoutId) => ipcRenderer.invoke("desktop-local:open", checkoutId),
    retry: (checkoutId) =>
      ipcRenderer.invoke("desktop-local:retry", checkoutId),
    checkForUpdates: () =>
      ipcRenderer.invoke("desktop-local:check-for-updates"),
    onHostState(listener) {
      const receive = (
        _event: electron.IpcRendererEvent,
        id: string,
        state: HostState,
      ) => listener(id, state);
      ipcRenderer.on("desktop-local:host-state", receive);
      return () =>
        ipcRenderer.removeListener("desktop-local:host-state", receive);
    },
  };
  contextBridge.exposeInMainWorld("moklyDesktop", local);
}
