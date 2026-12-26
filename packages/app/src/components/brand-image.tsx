/**
 * The brands whose own image an action may carry before its label. A brand
 * image keeps the brand's fixed colours in both schemes, so it is a picture
 * and not a glyph of the single-colour icon set, which takes the label's
 * colour.
 */
export type ActionBrand = "google";

/**
 * Each brand's one image, which the catalogue owns under `styles/product/` and
 * `scripts/sync-styles.mjs` serves from the public `folio/` folder.
 */
const brandFiles = {
  google: "/folio/product/google-g.png",
} as const satisfies Record<ActionBrand, string>;

/** The image's square box in px: the leading glyph of a large Button. */
const brandSize = 18;

/**
 * A brand image at its fixed size, never tinted, redrawn or stretched. It is
 * decorative, because the action's label names the control.
 */
export function BrandImage({ brand }: { brand: ActionBrand }) {
  return (
    <img
      src={brandFiles[brand]}
      alt=""
      width={brandSize}
      height={brandSize}
      draggable={false}
      style={{ display: "block", width: brandSize, height: brandSize }}
    />
  );
}
