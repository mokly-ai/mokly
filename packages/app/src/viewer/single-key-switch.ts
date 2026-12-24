import { createContext, useCallback, useState } from "react";

import { deviceStorage } from "../device-storage";

/**
 * The browser storage key that keeps the reader's choice of the viewer's
 * Single-key shortcuts switch, on this device only. The embedded viewer uses
 * no storage, so the app keeps the switch for it.
 */
export const singleKeySwitchKey = "mokly.single-key-shortcuts";

/** Whether a stored value turns the switch on or off, when it names either. */
function parseSingleKeySwitch(value: unknown): boolean | undefined {
  if (value === "on") return true;
  return value === "off" ? false : undefined;
}

/**
 * The switch as the reader left it on this device. Before they change it, a
 * value that names neither state, and storage that refuses the read leave it
 * on, as the viewer's default is.
 */
function readSingleKeySwitch(): boolean {
  try {
    return (
      parseSingleKeySwitch(deviceStorage()?.getItem(singleKeySwitchKey)) ?? true
    );
  } catch {
    return true;
  }
}

/**
 * Keep the reader's choice on this device, in place of any earlier one.
 * Storage that refuses the write leaves the choice to this page alone, and
 * the reader is not told, because the switch still applies.
 */
function writeSingleKeySwitch(on: boolean): void {
  try {
    deviceStorage()?.setItem(singleKeySwitchKey, on ? "on" : "off");
  } catch {
    return;
  }
}

/** The viewer props that give the switch its value and hear its changes. */
export interface SingleKeySwitch {
  singleKeyShortcuts: boolean;
  onSingleKeyShortcutsChange: (on: boolean) => void;
}

/**
 * Whether single-key shortcuts are on in the package viewer that holds a
 * cloud control, whose key hint names the keys that act. Outside the package
 * viewer it is `undefined`, because no host key acts there.
 */
export const SingleKeysContext = createContext<boolean | undefined>(undefined);

/**
 * The viewer's Single-key shortcuts switch, which this device keeps: the
 * stored value when the host mounts, and each change that the reader makes
 * in the key sheet, which applies at once and is stored.
 */
export function useSingleKeySwitch(): SingleKeySwitch {
  const [on, setOn] = useState(readSingleKeySwitch);
  const onChange = useCallback((next: boolean) => {
    setOn(next);
    writeSingleKeySwitch(next);
  }, []);
  return { singleKeyShortcuts: on, onSingleKeyShortcutsChange: onChange };
}
