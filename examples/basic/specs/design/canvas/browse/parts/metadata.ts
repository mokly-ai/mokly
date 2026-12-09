import { canvasDesignMetadata } from "../../parts/metadata.js";

/** The Browse states also follow the selection contract of the tabs. */
export const browseMetadata = {
  ...canvasDesignMetadata,
  relatedDocs: [
    ...canvasDesignMetadata.relatedDocs,
    "docs/protocol/mokly-viewer-selection.md",
  ],
} as const;
