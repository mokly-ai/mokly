import { mockLink } from "@mokly/mokly";

import { useCurrentPage } from "../../parts/design_navigation.js";

import type { CanvasDestination } from "./destinations.js";
import { InspectSection } from "./inspect.js";

/** A saved variant in the Variants list: the shown one, a link, or a picture. */
export interface InspectVariant {
  label: string;
  /** The variant is the shown one, or the one of the selected frame. */
  current?: boolean;
  /** The artboard that shows the variant chosen. */
  to?: CanvasDestination;
  /**
   * The variant changed since the branch point. The catalogue lists no
   * variants, so this list draws their changed mark.
   */
  changed?: boolean;
}

/** A variant's radio mark, its name, and its changed mark. */
function VariantContent({ variant }: { variant: InspectVariant }) {
  return (
    <>
      <span aria-hidden="true" className="cv-variant-mark" />
      {variant.label}
      {variant.changed ? (
        <>
          <span aria-hidden="true" className="cv-variant-changed" />
          <span className="cv-variant-changed-text">Changed</span>
        </>
      ) : null}
    </>
  );
}

/**
 * One variant of the list. A static artboard runs no script, so a variant
 * links to the artboard that shows it chosen, current where that is the
 * rendered artboard, and is otherwise a picture of itself.
 */
function VariantRow({ variant }: { variant: InspectVariant }) {
  const page = useCurrentPage();
  if (variant.to === undefined)
    return (
      <li
        aria-current={variant.current ? "true" : undefined}
        className="cv-variant"
      >
        <VariantContent variant={variant} />
      </li>
    );
  return (
    <li>
      <a
        aria-current={
          page(variant.to) ?? (variant.current ? "true" : undefined)
        }
        className="cv-variant"
        href={mockLink(variant.to)}
      >
        <VariantContent variant={variant} />
      </a>
    </li>
  );
}

/**
 * The entry's saved variants as a radio list, with the shown variant
 * checked. On a variant set, a variant opens its own page, which selects its
 * Light frame, and the list checks the variant of the selected frame.
 */
export function InspectVariants({
  variants,
}: {
  variants: readonly InspectVariant[];
}) {
  return (
    <InspectSection count={variants.length} title="Variants">
      <ul className="cv-variants">
        {variants.map((variant) => (
          <VariantRow key={variant.label} variant={variant} />
        ))}
      </ul>
    </InspectSection>
  );
}
