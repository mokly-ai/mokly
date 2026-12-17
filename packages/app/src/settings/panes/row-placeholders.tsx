import { createBadgeStyles } from "@firna/ui/badge";
import { buttonHeight } from "@firna/ui/button";
import { SkeletonBar } from "@firna/ui/skeleton";
import { useSharedUiTheme } from "@firna/ui/theme";

import { touchTarget } from "../../components/action";
import { ControlPlaceholder } from "../../components/placeholders";
import { useCompact } from "../../layout/viewport";

/**
 * The placeholder forms of two parts that a settings pane's rows draw while
 * their list is read, the same forms the catalogue draws from its own
 * `settings/row-placeholders.tsx`: a row's three-dot trigger and a row's
 * status badge, and the trigger's empty place on a row that offers no action.
 * The Account pane's GitHub note draws the badge's form too, while the session
 * is read. Each keeps the box that its part draws, read from the package's own
 * scale, so a waiting row and a loaded row keep one height.
 */

/**
 * The side of a row's three-dot trigger's square box, in px: the package's
 * compact control under a pointer and the touch target on a compact surface,
 * as `RowMenu` draws it.
 */
function useMenuTriggerSide(): number {
  return useCompact()
    ? Math.max(buttonHeight("sm"), touchTarget)
    : buttonHeight("sm");
}

/**
 * A row's three-dot trigger, or another compact icon-only control such as the
 * projects panel's Workspace settings cog, whose presence the answer decides:
 * a placeholder in the control's square box.
 */
export function MenuTriggerPlaceholder() {
  return <ControlPlaceholder size="sm" width={useMenuTriggerSide()} />;
}

/**
 * The empty place of a three-dot trigger on a row that offers no action, so
 * the text before it lines up with the rows that have a menu.
 */
export function MenuTriggerSpace() {
  return (
    <span
      className="fo-menu-space"
      style={{ width: useMenuTriggerSide() }}
      aria-hidden="true"
    />
  );
}

/**
 * A status badge, whose label the answer supplies: a placeholder pill of the
 * badge's own height at the density `StatusBadge` draws, `width` px wide, the
 * width of the badge that it stands for in its most common form.
 */
export function BadgePlaceholder({ width = 64 }: { width?: number }) {
  const { badge, label } = createBadgeStyles(useSharedUiTheme(), "md");
  return (
    <div className="fo-wait-control" aria-hidden="true">
      <SkeletonBar
        width={width}
        height={label.lineHeight + 2 * badge.paddingVertical}
        radius={badge.borderRadius}
      />
    </div>
  );
}
