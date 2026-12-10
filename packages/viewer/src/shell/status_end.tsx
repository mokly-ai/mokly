/**
 * The host's `statusEnd` slot: content that the shown entry's head shows
 * after its change status, in the head of its section on a wide canvas and in
 * the compact layout's entry bar, under the
 * [embeddable viewer contract](../../../../docs/protocol/mokly-viewer.md).
 * The shell passes the content to the head and never reads it.
 */

import { createContext, useContext } from "react";
import type { ReactNode, RefObject } from "react";

import { useShellRoot } from "./root_context.js";

const StatusEndContext = createContext<ReactNode>(undefined);

/** Give the shell below the host's content for the entry's head. */
export function StatusEndProvider({
  children,
  content,
}: {
  children: ReactNode;
  /** The slot's content; absent for an empty slot, which takes no space. */
  content?: ReactNode;
}) {
  return <StatusEndContext value={content}>{children}</StatusEndContext>;
}

/**
 * The host's content for the entry's head, and the ref of its container,
 * which the shell root keeps so that it can tell host content apart. One
 * head holds it at a time: the section's on a wide canvas, the entry bar's in
 * the compact layout.
 */
export function useStatusEnd(): {
  slot: ReactNode;
  slotRef: RefObject<HTMLDivElement | null> | undefined;
} {
  return {
    slot: useContext(StatusEndContext),
    slotRef: useShellRoot()?.elements.slots.ref("statusEnd"),
  };
}
