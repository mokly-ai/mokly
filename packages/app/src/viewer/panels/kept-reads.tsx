import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import type { HistoryRead } from "../../data/builds";

import type { Refs } from "./ref-rows";

/** The last answers of each of the command palette's reads, by what they are of. */
export interface KeptPaletteReads {
  refs: Map<string, Refs>;
  history: Map<string, HistoryRead>;
}

const Context = createContext<KeptPaletteReads | undefined>(undefined);

/**
 * Keeps the command palette's answers in memory while the reader is in the
 * pages of projects: the layout route of `[workspace]/[project]` mounts this
 * scope, and the router keeps that layout across a move to another branch or
 * another project. A palette that opens again lists the last answer at once.
 * Each key names its project. The answers go when the reader leaves the
 * projects' pages, as a sign-out does.
 */
export function KeptPaletteReadsScope({ children }: { children: ReactNode }) {
  const [reads] = useState((): KeptPaletteReads => ({
    refs: new Map(),
    history: new Map(),
  }));
  return <Context.Provider value={reads}>{children}</Context.Provider>;
}

/** The kept answers of the projects' pages, or undefined outside them. */
export function useKeptPaletteReads(): KeptPaletteReads | undefined {
  return useContext(Context);
}
