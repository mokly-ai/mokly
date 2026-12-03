import { comboboxInputA11y } from "@firna/ui/dropdown";
import { InputFrame } from "@firna/ui/input";
import type { InputFrameProps } from "@firna/ui/input";
import { useEffect, useState } from "react";

import { icons } from "../../components/icons";
import { useCompact } from "../../layout/viewport";
import { PanelLead } from "../panel";

import type { RowStep } from "./active-row";

/** What the search finds, which names the field. */
const searchLabel = "Find a branch or pull request";

/** A key press in the field, as the package's field hands it over. */
type KeyPress = Parameters<NonNullable<InputFrameProps["onKeyPress"]>>[0];

/** The field's handle, through which it takes the focus. */
interface Focusable {
  focus(): void;
}

/**
 * The key that a press names, or none while an input method composes, so the
 * Enter that commits a candidate never opens a row. The field hands over the
 * browser's keyboard event, whose composition flags its typed key data leaves
 * out, so they are read only where the event carries them.
 */
function pressedKey(event: KeyPress): string | undefined {
  const press = event.nativeEvent;
  const composing =
    ("isComposing" in press && press.isComposing === true) ||
    ("keyCode" in press && press.keyCode === 229);
  return composing ? undefined : press.key;
}

/**
 * The search that leads the switcher, in the panel's bar in place of the
 * visible title, as the catalogue's switcher draws it: the package's plain
 * field with the search glyph, which the field's own name labels for
 * assistive technology and shows as its placeholder. While the references
 * load or fail it keeps its place, disabled until there is something to
 * search, and it fades as a disabled control does.
 *
 * It is the combobox of the rows beneath it, and it keeps the focus while the
 * arrows move the active row and Enter opens it. The active row draws the
 * focus, so the field draws no ring of its own. On a pointer surface the
 * field takes the focus once it can be searched; on a touch surface it waits
 * for the reader, so the panel opens without the on-screen keyboard.
 */
export function SwitcherSearch({
  value,
  onChange,
  disabled,
  combobox,
  onFocusChange,
  onStep,
  onOpen,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled: boolean;
  /** The rows' container, whether it lists rows, and the active row's id. */
  combobox: Parameters<typeof comboboxInputA11y>[0];
  onFocusChange: (focused: boolean) => void;
  onStep: (step: RowStep) => void;
  onOpen: () => void;
}) {
  const compact = useCompact();
  const [field, setField] = useState<Focusable | null>(null);
  const takesFocus = !compact && !disabled;
  useEffect(() => {
    if (takesFocus) field?.focus();
  }, [field, takesFocus]);
  const onKeyPress = (event: KeyPress) => {
    const key = pressedKey(event);
    if (key === "ArrowDown" || key === "ArrowUp") {
      // The arrows move the active row, so the caret stays where it is.
      event.preventDefault();
      onStep(key === "ArrowDown" ? 1 : -1);
    } else if (key === "Enter") {
      event.preventDefault();
      onOpen();
    }
  };
  return (
    <PanelLead>
      <div className={disabled ? "fo-canvas-search-off" : undefined}>
        <InputFrame
          inputRef={setField}
          nativeID="publication-search"
          accessibilityLabel={searchLabel}
          placeholder={searchLabel}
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
