/**
 * The other readers that a host passes to one embedded viewer: their
 * pointers, their canvas selections, and the entries that they read. Each
 * prop has its own context, so a pointer's move draws the pointers again and
 * not the catalogue or the frames. The standalone shell has no other
 * readers, so its containers read the empty defaults.
 */

import { createContext, useContext } from "react";

import type {
  CatalogueReader,
  RemoteCursor,
  RemoteSelection,
} from "../host/presence.js";

/** No other reader's pointer, selection or entry. */
export const NO_CURSORS: readonly RemoteCursor[] = [];
export const NO_SELECTIONS: readonly RemoteSelection[] = [];
export const NO_READERS: readonly CatalogueReader[] = [];

export const RemoteCursorsContext = createContext(NO_CURSORS);
export const RemoteSelectionsContext = createContext(NO_SELECTIONS);
export const CatalogueReadersContext = createContext(NO_READERS);

/** The pointers of the other readers of the viewer that holds the caller. */
export function useRemoteCursors(): readonly RemoteCursor[] {
  return useContext(RemoteCursorsContext);
}

/** The canvas selections of the other readers. */
export function useRemoteSelections(): readonly RemoteSelection[] {
  return useContext(RemoteSelectionsContext);
}

/** The entries that the other readers read. */
export function useCatalogueReaders(): readonly CatalogueReader[] {
  return useContext(CatalogueReadersContext);
}
