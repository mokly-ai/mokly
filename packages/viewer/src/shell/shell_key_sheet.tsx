/**
 * The key sheet of the shell and the Single-key shortcuts switch. The
 * provider holds the switch, which a standalone shell keeps in origin
 * storage and an embedded viewer can get from its host, and whether the
 * sheet is open. It mirrors both and the key table into the shell's elements,
 * where the key listener and the frame key route read them. `ShellKeySheet` renders
 * `@mokly/ui/key-sheet` while the sheet is open, and gives the `?` key its
 * action. `useShellKeyHints` gives a part the keys that its controls name,
 * and `useSingleKeys` gives the switch to a part that names keys alone.
 */

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import type { ReactNode } from "react";

import { useKeyPlatform, type KeyPlatform } from "@mokly/ui/key-cap";
import { KeySheet } from "@mokly/ui/key-sheet";
import type { KeyHints } from "@mokly/ui/key-tooltip";

import { keepEqualJson } from "../catalogue/json_values.js";

import type { EmbeddedKeyState } from "./embedded_key_state.js";
import {
  embeddedKeyCommands,
  NO_HOST_KEYS,
  type HostKeyCommand,
} from "./host_keys.js";
import { useShellRoot } from "./root_context.js";
import {
  DEFAULT_SHELL_FRAME_KEYS,
  shellFrameKeys,
} from "./shell_frame_keys.js";
import { useShellKeyAction } from "./shell_key_bindings.js";
import {
  projectKeySheetGroups,
  shellKeyHints,
  shellKeySheetGroups,
} from "./shell_key_sheet_rows.js";
import { SHELL_KEY_COMMANDS, type ShellKeyId } from "./shell_key_table.js";
import {
  memorySwitch,
  storedSwitch,
  type SwitchPreference,
} from "./switch_preference.js";

/** Origin-local key holding `on` or `off`. */
export const SINGLE_KEYS_STORAGE_KEY = "mokly:single-key-shortcuts";

interface ShellKeys {
  embedded: boolean;
  frameKeys: readonly string[];
  hostKeys: readonly HostKeyCommand[];
  platform: KeyPlatform;
  /** Whether single-key shortcuts are on. */
  singleKeys: boolean;
  setSingleKeys(on: boolean): void;
  sheetOpen: boolean;
  setSheetOpen(open: boolean): void;
}

const ShellKeysContext = createContext<ShellKeys | undefined>(undefined);

/** The origin's storage, which a blocked origin refuses to give. */
function originStorage(): Storage | undefined {
  return typeof localStorage === "undefined" ? undefined : localStorage;
}

/** Hold the switch and the sheet of one shell. */
export function ShellKeysProvider({
  children,
  embedded,
  embeddedKeys,
  preference: given,
}: {
  children: ReactNode;
  embedded: boolean;
  embeddedKeys?: EmbeddedKeyState | undefined;
  /** The switch's preference; by default the delivery's own. */
  preference?: SwitchPreference | undefined;
}) {
  const [preference] = useState(
    () =>
      given ??
      (embedded
        ? memorySwitch()
        : storedSwitch(SINGLE_KEYS_STORAGE_KEY, originStorage)),
  );
  const keptKeys = useSyncExternalStore(
    preference.subscribe,
    preference.read,
    () => true,
  );
  const hostKeys = embeddedKeys?.hostKeys ?? NO_HOST_KEYS;
  const hostTabs = embeddedKeys?.hostTabs;
  const singleKeys = embeddedKeys?.singleKeys ?? keptKeys;
  const setSingleKeys = embeddedKeys?.setSingleKeys ?? preference.write;
  const commands = useMemo(
    () => (embedded ? embeddedKeyCommands(hostKeys) : SHELL_KEY_COMMANDS),
    [embedded, hostKeys],
  );
  // A new list goes to every frame, so equal names keep the list.
  const frameList = useRef<readonly string[]>([]);
  frameList.current = keepEqualJson(
    frameList.current,
    shellFrameKeys(commands, singleKeys, hostTabs),
  );
  const frameKeys = frameList.current;
  const [sheetOpen, setSheetOpen] = useState(false);
  const platform = useKeyPlatform();
  const keyState = useShellRoot()?.elements.keyState;
  useLayoutEffect(() => {
    if (!keyState) return;
    keyState.commands = commands;
    keyState.frameKeys = frameKeys;
    keyState.singleKeys = singleKeys;
    keyState.sheetOpen = sheetOpen;
  }, [commands, frameKeys, keyState, sheetOpen, singleKeys]);
  const value = useMemo<ShellKeys>(
    () => ({
      embedded,
      frameKeys,
      hostKeys,
      platform,
      singleKeys,
      setSingleKeys,
      sheetOpen,
      setSheetOpen,
    }),
    [
      embedded,
      frameKeys,
      hostKeys,
      platform,
      setSingleKeys,
      sheetOpen,
      singleKeys,
    ],
  );
  return <ShellKeysContext value={value}>{children}</ShellKeysContext>;
}

/** The accepted host commands in the host's order. */
export function useHostKeys(): readonly HostKeyCommand[] {
  return useContext(ShellKeysContext)?.hostKeys ?? NO_HOST_KEYS;
}

/** The key names that each canvas frame receives, in the shell's current state. */
export function useCanvasKeys(): readonly string[] {
  return useContext(ShellKeysContext)?.frameKeys ?? DEFAULT_SHELL_FRAME_KEYS;
}

/** Whether single-key shortcuts are on; on outside a provider. */
export function useSingleKeys(): boolean {
  return useContext(ShellKeysContext)?.singleKeys ?? true;
}

/** The keys of a part's controls, by the command that each control runs. */
export function useShellKeyHints<Control extends string>(
  controls: Readonly<Record<Control, ShellKeyId>>,
): KeyHints<Control> | undefined {
  const keys = useContext(ShellKeysContext);
  const platform = keys?.platform;
  const singleKeys = keys?.singleKeys;
  return useMemo(
    () =>
      platform === undefined || singleKeys === undefined
        ? undefined
        : shellKeyHints(controls, platform, singleKeys),
    [controls, platform, singleKeys],
  );
}

/** Open the key sheet, as the Keyboard shortcuts button does. */
export function useOpenKeySheet(): (() => void) | undefined {
  const setSheetOpen = useContext(ShellKeysContext)?.setSheetOpen;
  return useMemo(
    () => (setSheetOpen ? () => setSheetOpen(true) : undefined),
    [setSheetOpen],
  );
}

/**
 * The key sheet while it is open. `?` and Ctrl+Shift+? open it; while it is
 * open, it takes every key, and Escape and Close close it.
 */
export function ShellKeySheet() {
  const keys = useContext(ShellKeysContext);
  const setSheetOpen = keys?.setSheetOpen;
  const open = useCallback(() => {
    if (!setSheetOpen) return false;
    setSheetOpen(true);
    return true;
  }, [setSheetOpen]);
  useShellKeyAction("keySheet", open);
  const embedded = keys?.embedded ?? false;
  const groups = useMemo(() => shellKeySheetGroups(!embedded), [embedded]);
  const hostKeys = keys?.hostKeys ?? NO_HOST_KEYS;
  const extraGroups = useMemo(
    () => projectKeySheetGroups(hostKeys),
    [hostKeys],
  );
  if (!keys?.sheetOpen) return null;
  return (
    <KeySheet
      extraGroups={extraGroups}
      groups={groups}
      onClose={() => keys.setSheetOpen(false)}
      onSingleKeysChange={keys.setSingleKeys}
      platform={keys.platform}
      singleKeys={keys.singleKeys}
    />
  );
}
