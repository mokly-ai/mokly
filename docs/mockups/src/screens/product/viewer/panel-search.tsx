import { InputFrame } from "@firna/ui/input";

import type { Viewport } from "@mokly/mokly";

import { staticNoop } from "../../../components/static-controls";
import { icons } from "../icons";

/**
 * The search that leads the switcher and the projects panel, in the bar in
 * place of the visible title: the package's plain field with the search glyph,
 * which the field's own name labels for assistive technology and shows as its
 * placeholder. While the panel's read runs or after it failed, the field keeps
 * its place, disabled until there is something to search. It draws no ring of
 * its own: the active row draws the focus, and the caret marks it while no row
 * is listed.
 */
export function PanelSearch({
  label,
  value,
  disabled,
  viewport,
}: {
  /** What the search finds, which names the field. */
  label: string;
  value: string;
  disabled: boolean;
  viewport: Viewport;
}) {
  return (
    <div className={disabled ? "fo-canvas-search-off" : undefined}>
      <InputFrame
        nativeID="publication-search"
        accessibilityLabel={label}
        placeholder={label}
        prefixIcon={icons.search}
        variant="plain"
        focusIndicator="none"
        size={viewport === "mobile" ? "lg" : "md"}
        value={value}
        onChangeText={staticNoop}
        autoComplete="off"
        editable={!disabled}
        aria-disabled={disabled}
        tabIndex={disabled ? -1 : 0}
      />
    </div>
  );
}
