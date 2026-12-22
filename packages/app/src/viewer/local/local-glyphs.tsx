import { resolveStatusDotColor } from "@firna/ui/status-dot";
import { useSharedUiTheme } from "@firna/ui/theme";
import { statusTones } from "@mokly-cloud/tokens/shared-ui-theme";
import { Folder, Laptop } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke, icons } from "../../components/icons";
import type { CheckoutShows } from "../../local/host-view";
import { checkoutTones } from "../../local/host-view";

/**
 * The glyphs of local mode that the product's icon set has no name for, as
 * the catalogue's `docs/mockups/src/screens/product/local-icons.tsx` draws
 * them: the repository's folder and the laptop of the Local mark. Each is
 * drawn as the product's icons are, from the same family at one stroke width,
 * and assistive technology skips it, because the words beside it name it.
 */
const glyphs = {
  folder: Folder,
  local: Laptop,
} as const satisfies Record<string, LucideIcon>;

/** A decorative glyph of local mode in the inherited text colour. */
export function LocalGlyph({
  name,
  size = iconSize.row,
}: {
  name: keyof typeof glyphs;
  size?: number;
}) {
  const Glyph = glyphs[name];
  return (
    <Glyph
      size={size}
      strokeWidth={iconStroke}
      color="currentColor"
      aria-hidden
    />
  );
}

/** The size of the checkout pill's mark, in px. */
const markSize = 12;

/**
 * The shape of each host state's mark: the laptop of the Local mark while the
 * screens are live, a clock while the host starts, an alert after it failed
 * and a dash while it cannot start. Each state takes its own shape, so the
 * pill never says a state by its colour alone.
 */
const checkoutGlyphs = {
  local: Laptop,
  starting: icons.pending,
  failed: icons.problem,
  stopped: icons.absent,
} as const satisfies Record<CheckoutShows, LucideIcon>;

/**
 * The checkout pill's mark of the host's state, in the colour of its tone's
 * status dot, with a heavier stroke than a chrome glyph, so it reads at its
 * small size. The pill's name says the state in words, so the mark is
 * decorative.
 */
export function CheckoutMark({ shows }: { shows: CheckoutShows }) {
  const theme = useSharedUiTheme();
  const Glyph = checkoutGlyphs[shows];
  return (
    <span className="fo-checkout-mark" aria-hidden="true">
      <Glyph
        size={markSize}
        strokeWidth={2}
        color={resolveStatusDotColor(
          theme.colors,
          statusTones[checkoutTones[shows]],
        )}
        aria-hidden
      />
    </span>
  );
}
