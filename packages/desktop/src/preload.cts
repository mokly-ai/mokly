// eslint-disable-next-line @typescript-eslint/no-require-imports -- Electron runs sandboxed preloads as CommonJS.
import electron = require("electron");

import type { DesktopAuthBridge } from "./auth-bridge";
import type {
  DesktopLocalBridge,
  HostState,
  LocalCallMethod,
  LocalChannel,
} from "./local-bridge";

const { contextBridge, ipcRenderer } = electron;

type LocalInvocation<Method extends LocalCallMethod> = ((
  ...args: Parameters<DesktopLocalBridge[Method]>
) => ReturnType<DesktopLocalBridge[Method]>) & {
  // Keep channels distinct when two methods have the same signature.
  readonly channel?: LocalChannel<Method>;
};
type LocalPreload = {
  [Method in LocalCallMethod]: LocalInvocation<Method>;
} & Pick<DesktopLocalBridge, "onHostState">;

function call<Method extends LocalCallMethod>(
  method: Method,
): LocalInvocation<Method> {
  const channel: LocalChannel<Method> = `desktop-local:${method}`;
  return (...args) =>
    // Electron's invoke returns any. The main handler owns the result type.
    ipcRenderer.invoke(channel, ...args) as ReturnType<
      DesktopLocalBridge[Method]
    >;
}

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
  const channel: LocalChannel<"host-state"> = "desktop-local:host-state";
  const local: LocalPreload = {
    repositories: call("repositories"),
    chooseFolder: call("chooseFolder"),
    readFolder: call("readFolder"),
    addRepository: call("addRepository"),
    open: call("open"),
    retry: call("retry"),
    checkForUpdates: call("checkForUpdates"),
    onHostState(listener) {
      const receive = (
        _event: electron.IpcRendererEvent,
        id: string,
        state: HostState,
      ) => listener(id, state);
      ipcRenderer.on(channel, receive);
      return () => ipcRenderer.removeListener(channel, receive);
    },
  };
  contextBridge.exposeInMainWorld("moklyDesktop", local);
}
