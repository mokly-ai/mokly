import { comboboxInputA11y } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import type { InputFrameProps } from "@firna/ui/input";
import { useEffect, useState } from "react";

import { icons } from "../../components/icons";
import { useCompact } from "../../layout/viewport";
import { PanelLead } from "../panel";

import { rowKeyAction } from "./active-row";
import type { RowStep, RowTab } from "./active-row";

/** What the search finds, which names the field. */
const searchLabel = "Find a branch or pull request";

/** A key press in the field, as the package's field hands it over. */
type KeyPress = Parameters<NonNullable<InputFrameProps["onKeyPress"]>>[0];

/** The field's handle, through which it takes the focus. */
interface Focusable {
  focus(): void;
}

/**
 * The search that leads the command palette, in the panel's bar in place of the
 * visible title, as the catalogue's palette draws it: the package's plain
 * field with the search glyph, which the field's own name labels for
 * assistive technology and shows as its placeholder. While the references
 * load or fail it keeps its place, disabled until there is something to
 * search, and it fades as a disabled control does.
 *
 * It is the combobox of the rows beneath it, and it keeps the focus while the
 * arrows move the active row and Enter opens it, as `rowKeyAction` decides:
 * an arrow with a modifier stays the field's own text command. The active
 * row draws the focus, so the field draws no ring of its own. On a pointer
 * surface the field takes the focus once it can be searched; on a touch
 * surface it waits for the reader, so the panel opens without the on-screen
 * keyboard. The command palette names the field Search and gives each tab's
 * placeholder.
 */
export function PaletteSearch({
  label = searchLabel,
  placeholder = label,
  value,
  onChange,
  disabled,
  combobox,
  onFocusChange,
  onStep,
  onOpen,
}: {
  /** The field's name for assistive technology. */
  label?: string;
  /** What the empty field shows, its name unless the caller says otherwise. */
  placeholder?: string;
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  /** The rows' listbox, whether it lists rows, and the active option's id. */
  combobox: Parameters<typeof comboboxInputA11y>[0];
  onFocusChange: (focused: boolean) => void;
  onStep: (step: RowStep) => void;
  onOpen: (tab: RowTab) => void;
}) {
  const compact = useCompact();
  const [field, setField] = useState<Focusable | null>(null);
  const takesFocus = !compact && !disabled;
  useEffect(() => {
    if (takesFocus) field?.focus();
  }, [field, takesFocus]);
  const onKeyPress = (event: KeyPress) => {
    const action = rowKeyAction(event.nativeEvent);
    if (action === undefined) return;
    // A step keeps the caret where it is, and every Enter keeps the field from
    // blurring, as the single-line field does on an Enter whose default runs.
    event.preventDefault();
    if (action.kind === "step") onStep(action.step);
    else if (action.kind === "open") onOpen(action.tab);
  };
  return (
    <PanelLead>
      <div className={disabled ? "fo-canvas-search-off" : undefined}>
        <InputFrame
          inputRef={setField}
          nativeID="publication-search"
          accessibilityLabel={label}
          placeholder={placeholder}
          prefixIcon={icons.search}
          variant="plain"
          focusIndicator="none"
          size={compact ? "lg" : "md"}
          value={value}
          onChangeText={onChange}
          autoComplete="off"
          editable={!disabled}
          aria-disabled={disabled}
          tabIndex={disabled ? -1 : 0}
          {...comboboxInputA11y(combobox)}
          onFocus={() => onFocusChange(true)}
          onBlur={() => onFocusChange(false)}
          onKeyPress={onKeyPress}
        />
      </div>
    </PanelLead>
  );
}
