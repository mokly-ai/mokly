import { useEffect, useMemo, useRef } from "react";

import {
  isShiftedDigitKey,
  shellKeyCollisionName,
} from "@mokly/frame/internal";
import { isSingleCharacterKey } from "@mokly/ui/key-cap";

import type { ViewerHostKey } from "../host/keys.js";

import {
  EMBEDDED_SHELL_KEY_COMMANDS,
  type KeyBinding,
  type ShellKeyCommand,
} from "./shell_key_table.js";

export interface HostKeyCommand extends Omit<ViewerHostKey, "key"> {
  place: "host";
  keys: readonly [KeyBinding];
  repeat: false;
}

export const NO_HOST_KEYS: readonly HostKeyCommand[] = [];

const RESERVED_KEYS = new Set(
  EMBEDDED_SHELL_KEY_COMMANDS.flatMap(({ keys }) =>
    keys.map(({ name }) => shellKeyCollisionName(name)),
  ),
);

/** Append the host commands. Within them, a shifted digit matches first. */
export function embeddedKeyCommands(
  hostKeys: readonly HostKeyCommand[],
): readonly (ShellKeyCommand | HostKeyCommand)[] {
  const shiftedDigits: HostKeyCommand[] = [];
  const otherKeys: HostKeyCommand[] = [];
  for (const command of hostKeys) {
    const group = isShiftedDigitKey(command.keys[0].name)
      ? shiftedDigits
      : otherKeys;
    group.push(command);
  }
  return [...EMBEDDED_SHELL_KEY_COMMANDS, ...shiftedDigits, ...otherKeys];
}

interface ExcludedKey {
  id: string;
  key: string;
  reason: string;
}

function exclusionReason(
  { id, key }: ViewerHostKey,
  name: string | undefined,
  ids: ReadonlySet<string>,
  names: ReadonlySet<string>,
): string | undefined {
  if (name === undefined) return `"${key}" is not a key name`;
  if (RESERVED_KEYS.has(name)) return `the shell uses "${key}"`;
  if (ids.has(id)) return "an earlier host key has this id";
  if (names.has(name)) return `an earlier host key uses "${key}"`;
}

function hostKeyList(list: readonly ViewerHostKey[] | undefined) {
  const kept: HostKeyCommand[] = [];
  const excluded: ExcludedKey[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const entry of list ?? []) {
    const { id, key, ...command } = entry;
    const name = shellKeyCollisionName(key);
    const reason = exclusionReason(entry, name, ids, names);
    ids.add(id);
    if (name !== undefined) names.add(name);
    if (reason !== undefined) excluded.push({ id, key, reason });
    else
      kept.push({
        ...command,
        id,
        keys: [{ name: key, singleCharacter: isSingleCharacterKey(key) }],
        place: "host",
        repeat: false,
      });
  }
  return { kept: kept.length ? kept : NO_HOST_KEYS, excluded };
}

/** Browser bundlers supply this constant when they build the host. */
declare const process: { env: { NODE_ENV?: string } };

function developmentBuild(): boolean {
  try {
    return process.env.NODE_ENV === "development";
  } catch {
    // The package can also run as a browser module without a bundler.
    return false;
  }
}

/** Keep valid commands and warn once for each excluded entry in development. */
export function useHostKeyCommands(
  list: readonly ViewerHostKey[] | undefined,
): readonly HostKeyCommand[] {
  const { kept, excluded } = useMemo(() => hostKeyList(list), [list]);
  const warned = useRef(new Map<string, number>());
  useEffect(() => {
    if (!excluded.length || !developmentBuild()) return;
    const occurrences = new Map<string, number>();
    for (const { id, key, reason } of excluded) {
      const signature = JSON.stringify([id, key, reason]);
      const count = (occurrences.get(signature) ?? 0) + 1;
      occurrences.set(signature, count);
      if (count <= (warned.current.get(signature) ?? 0)) continue;
      warned.current.set(signature, count);
      console.warn(
        `Mokly viewer: the host key "${id}" is left out, because ${reason}.`,
      );
    }
  }, [excluded]);
  return kept;
}
