import { canvasDesignMetadata } from "../../parts/metadata.js";

/** The Layers states also follow the canvas selection contract. */
export const layersMetadata = {
  ...canvasDesignMetadata,
  relatedDocs: [
    ...canvasDesignMetadata.relatedDocs,
    "docs/protocol/mokly-viewer-selection.md",
    "docs/protocol/mokly-viewer-selection-canvas.md",
  ],
} as const;
