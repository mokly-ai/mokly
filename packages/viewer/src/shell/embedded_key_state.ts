import { useCallback, useMemo, useState } from "react";

import type { HostKeyCommand } from "./host_keys.js";

export interface EmbeddedKeyState {
  hostKeys: readonly HostKeyCommand[];
  singleKeys: boolean;
  setSingleKeys(on: boolean): void;
}

/** Keep the embedded choice for the viewer's mount, including source changes. */
export function useEmbeddedKeyState(
  hostKeys: readonly HostKeyCommand[],
  value: boolean | undefined,
  onChange: ((on: boolean) => void) | undefined,
): EmbeddedKeyState {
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
    () => ({ hostKeys, singleKeys, setSingleKeys }),
    [hostKeys, setSingleKeys, singleKeys],
  );
}
