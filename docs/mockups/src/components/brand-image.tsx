import { useRepositoryFile } from "../resource-root";

/**
 * Serializable names of the brand images an action may carry before its
 * label. A brand image keeps the brand's own colours in both schemes, so it is
 * a picture rather than a glyph of the single-colour icon set, which tints each
 * glyph to the label.
 */
export const buttonBrands = ["google"] as const;

/** The brand image vocabulary an action is allowed to draw. */
export type ButtonBrand = (typeof buttonBrands)[number];

/**
 * Each brand's one committed image. It lives under `styles/`, which the
 * application copies to its public folder, so both draw the same file.
 */
const brandFiles = {
  google: "docs/mockups/styles/product/google-g.png",
} as const satisfies Record<ButtonBrand, string>;

/** The image's square box in px: the leading glyph of a large Button. */
const brandSize = 18;

/**
 * A brand image at its fixed size, never tinted, redrawn or stretched. It is
 * decorative: the Button's label names the control. A low fetch priority keeps
 * React from hoisting a preload link before the document's wrapper, as the
 * emails' logos do.
 */
export function BrandImage({ brand }: { brand: ButtonBrand }) {
  const source = useRepositoryFile(brandFiles[brand]);
  return (
    <img
      src={source}
      alt=""
      width={brandSize}
      height={brandSize}
      draggable={false}
      fetchPriority="low"
      style={{ display: "block", width: brandSize, height: brandSize }}
    />
  );
}
