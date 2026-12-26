import type { HistoryEntry } from "../../api/types";

export function historyEntry(fields: Partial<HistoryEntry> = {}): HistoryEntry {
  return {
    sha: "76d15b689ce73bad1e39aa6323368134c7785b1e",
    title: null,
    author: null,
    time: "2025-03-03T10:05:00Z",
    publicationId: null,
    uploadId: null,
    failedBuildId: null,
    uploadFailed: false,
    ...fields,
  };
}
