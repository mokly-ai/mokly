import type { ReactNode } from "react";

import type {
  ArtboardVariant,
  ArtboardViewport,
} from "../../../parts/artboards.js";
import { canvasDesignMetadata } from "../../parts/metadata.js";

/** A saved state of an evidence screen, with its artboard in each viewport. */
export function evidenceState(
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
