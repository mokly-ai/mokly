import { canvasDesignMetadata } from "../../parts/metadata.js";

/** The element states also follow the canvas selection contract. */
export const elementDesignMetadata = {
  ...canvasDesignMetadata,
  relatedDocs: [
    ...canvasDesignMetadata.relatedDocs,
    "docs/protocol/mokly-viewer-selection-canvas.md",
  ],
} as const;
