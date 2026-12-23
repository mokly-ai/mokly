import type { ReactNode } from "react";

import type {
  ArtboardVariant,
  ArtboardViewport,
} from "../../../parts/artboards.js";
import { canvasDesignMetadata } from "../../parts/metadata.js";

/** A saved state of an explorer screen, with its artboard in each viewport. */
export function explorerState(
  slug: string,
  title: string,
  description: string,
  render: (viewport: ArtboardViewport) => ReactNode,
): ArtboardVariant {
  return {
    colorSchemes: canvasDesignMetadata.colorSchemes,
    description,
    desktop: render("desktop"),
    mobile: render("mobile"),
    slug,
    title,
  };
}
