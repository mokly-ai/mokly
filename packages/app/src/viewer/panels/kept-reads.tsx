import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import type { HistoryPage } from "../../data/history";

import type { Refs } from "./ref-rows";

/** The last answers of each of the command palette's reads, by what they are of. */
export interface KeptPaletteReads {
  refs: Map<string, Refs>;
  history: Map<string, HistoryPage>;
}

const noReads = (): KeptPaletteReads => ({
  refs: new Map(),
  history: new Map(),
});

const Context = createContext<KeptPaletteReads | undefined>(undefined);

/**
 * Keeps the command palette's answers in memory while the reader is in the
 * pages of projects: the layout route of `[workspace]/[project]` mounts this
 * scope, and the router keeps that layout across a move to another branch or
 * another project. A palette that opens again lists the last answer at once.
 * Each key names its project. The answers go when the reader leaves the
 * projects' pages, and when `reader` changes: a public project's viewer stays
 * open after a sign-out, and a member's answers can list more than it shows to
 * others.
 */
export function KeptPaletteReadsScope({
  reader,
  children,
}: {
  /** The signed-in reader's ID, or undefined while nobody is known to be. */
  reader: string | undefined;
  children: ReactNode;
}) {
  const [kept, setKept] = useState(() => ({ reader, reads: noReads() }));
  if (kept.reader !== reader) setKept({ reader, reads: noReads() });
  return <Context.Provider value={kept.reads}>{children}</Context.Provider>;
}

/** The kept answers of the projects' pages, or undefined outside them. */
export function useKeptPaletteReads(): KeptPaletteReads | undefined {
  return useContext(Context);
}
