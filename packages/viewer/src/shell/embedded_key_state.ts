import { useCallback, useMemo, useRef, useState } from "react";

import { keepEqualJson } from "../catalogue/json_values.js";
import type { ViewerHostTab } from "../host/types.js";

import type { HostKeyCommand } from "./host_keys.js";

export interface EmbeddedKeyState {
  hostKeys: readonly HostKeyCommand[];
  /** The ids of the host tabs that the right panel offers. */
  hostTabs: readonly string[];
  singleKeys: boolean;
  setSingleKeys(on: boolean): void;
}

/** Keep the embedded choice for the viewer's mount, including source changes. */
export function useEmbeddedKeyState(
  hostKeys: readonly HostKeyCommand[],
  value: boolean | undefined,
  onChange: ((on: boolean) => void) | undefined,
  tabs: readonly ViewerHostTab[] = [],
): EmbeddedKeyState {
  // A host can render new tab content often, and the frames need only a new
  // set of tabs.
  const hostTabs = useRef<readonly string[]>([]);
  hostTabs.current = keepEqualJson(
    hostTabs.current,
    tabs.map(({ id }) => id),
  );
  const offered = hostTabs.current;
  const [choice, setChoice] = useState({ host: value, on: value ?? true });
  const singleKeys = choice.host === value ? choice.on : (value ?? choice.on);
  if (choice.host !== value) setChoice({ host: value, on: singleKeys });

  const setSingleKeys = useCallback(
    (on: boolean) => {
      setChoice({ host: value, on });
      onChange?.(on);
    },
    [onChange, value],
  );
  return useMemo(
    () => ({ hostKeys, hostTabs: offered, singleKeys, setSingleKeys }),
    [hostKeys, offered, setSingleKeys, singleKeys],
  );
}
