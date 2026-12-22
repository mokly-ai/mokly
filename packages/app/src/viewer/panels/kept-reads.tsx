import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import type { HistoryRead } from "../../data/builds";

import type { Refs } from "./ref-rows";

/** The last answer of each of the command palette's reads, by its key. */
export interface KeptPaletteReads {
  refs: Map<string, Refs>;
  history: Map<string, HistoryRead>;
}

const Context = createContext<KeptPaletteReads | undefined>(undefined);

/**
 * Keeps the command palette's answers in memory for every page of a project:
 * the layout route of `[workspace]/[project]` mounts this scope, so a palette
 * that opens again, also after a move to another branch, lists the last answer
 * at once. The answers go when the reader leaves the project's pages, as a
 * sign-out does.
 */
export function KeptPaletteReadsScope({ children }: { children: ReactNode }) {
  const [reads] = useState((): KeptPaletteReads => ({
    refs: new Map(),
    history: new Map(),
  }));
  return <Context.Provider value={reads}>{children}</Context.Provider>;
}

/** The kept answers of the project's pages, or undefined outside them. */
export function useKeptPaletteReads(): KeptPaletteReads | undefined {
  return useContext(Context);
}
