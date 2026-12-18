import { useSharedUiTheme } from "@firna/ui/theme";
import { stateMarkColor } from "@mokly-cloud/tokens/shared-ui-theme";
import { Folder, Laptop } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { stateMarkSize } from "../../components/controls";
import { iconSize, iconStroke } from "../../components/icons";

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

/**
 * The Local mark: the laptop in the tone of a ready mark, with the pill's
 * heavier stroke, so it reads at its small size. The pill's name says Local
 * in words, so the mark is decorative.
 */
export function LocalMark() {
  const theme = useSharedUiTheme();
  return (
    <span className="fo-state-mark" aria-hidden="true">
      <Laptop
        size={stateMarkSize}
        strokeWidth={2}
        color={stateMarkColor(theme, "success")}
        aria-hidden
      />
    </span>
  );
}
