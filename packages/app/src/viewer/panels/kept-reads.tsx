import { createContext, useContext, useState } from "react";
import type { ReactNode } from "react";

import type { HistoryEntry } from "../../api/types";
import { rowPublication } from "../../data/history";
import type { HistoryPage } from "../../data/history";
import type { Thread } from "../../data/threads";
import type { KeptAnswers } from "../../data/use-resource";

import type { Refs } from "./ref-rows";

/** The last answers of each of the command palette's reads, by what they are of. */
export interface KeptPaletteReads {
  refs: Map<string, Refs>;
  /** The archived threads of each project. */
  archived: Map<string, readonly Thread[]>;
  /** History's page of each reference, whatever the stage shows. */
  history: Map<string, HistoryPage["items"]>;
  /** The row that each stage's last read pins, or none, by the whole stage. */
  pinned: Map<string, HistoryEntry | undefined>;
}

const noReads = (): KeptPaletteReads => ({
  refs: new Map(),
  archived: new Map(),
  history: new Map(),
  pinned: new Map(),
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

/**
 * History's kept answers for one stage: the page of a reference, with the
 * pinned row of that `stage` alone while the page lacks that row, so no page
 * brings the pinned row of an earlier stage. A pinned row that is not the
 * upload `publicationId` on the stage stands for its commit alone, so any row of
 * that commit takes its place. The row of a linked project, with a null
 * `uploadId`, always stands for its commit.
 */
export function keptHistory(
  { history, pinned }: KeptPaletteReads,
  stage: string,
  publicationId: string | undefined,
): KeptAnswers<HistoryPage> {
  return {
    get: (reference) => {
      const items = history.get(reference);
      if (items === undefined) return undefined;
      const row = pinned.get(stage);
      const own =
        row !== undefined &&
        row.uploadId !== null &&
        rowPublication(row) === publicationId;
      return items.some(
        (item) =>
          item.sha === row?.sha &&
          (!own || rowPublication(item) === publicationId),
      )
        ? { items }
        : { items, pinned: row };
    },
    set: (reference, read) => {
      history.set(reference, read.items);
      pinned.set(stage, read.pinned);
    },
    delete: (reference) => {
      history.delete(reference);
      pinned.delete(stage);
    },
  };
}

/** The kept answers of the projects' pages, or undefined outside them. */
export function useKeptPaletteReads(): KeptPaletteReads | undefined {
  return useContext(Context);
}
