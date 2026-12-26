import type { CatalogueReadModel, EntryDetail } from "@mokly/model";

import type { ViewerError } from "./types.js";

/** The catalogue that the stage installed, with the details that match it. */
export interface ViewerSourceSnapshot {
  readonly index: CatalogueReadModel;
  /** The identity of the source, which stays across a live revision refresh. */
  readonly source: object;
  /** The host's tag for the source, not for the latest requested props. */
  readonly tag: object | undefined;
  readDetail(
    path: string,
    snapshotId?: string,
    signal?: AbortSignal,
  ): Promise<EntryDetail | undefined>;
}

export type ViewerSourceChange =
  | { kind: "installed"; snapshot: ViewerSourceSnapshot }
  | {
      kind: "failed";
      error: ViewerError;
      retained: boolean;
      retry(): void;
    };
