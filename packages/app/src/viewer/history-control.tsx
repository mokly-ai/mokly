import { useContext, useLayoutEffect, useRef } from "react";
import type { View } from "react-native";

import { useKeyPlatform } from "@mokly/ui/key-cap";
import { useKeyTooltip } from "@mokly/ui/key-tooltip";

import { Action } from "../components/action";

import { Slot } from "./chrome";
import type { BarPress } from "./chrome";
import { historyKey } from "./host-keys";
import { SingleKeysContext } from "./single-key-switch";

/** The control's name, which its key tooltip shows. */
const label = "History";

const shortcuts = "aria-keyshortcuts";

/**
 * History in the bar: its clock alone, named History, with the key tooltip
 * of the package's own controls below it on hover and on keyboard focus. The
 * tooltip and `aria-keyshortcuts` name the host key that opens History, which
 * acts only in the package viewer, so on the cloud's own bar the tooltip
 * holds the name alone.
 */
export function HistoryControl({
  testID,
  onPress,
  open,
  disabled,
  slotRef,
  waiting,
}: BarPress) {
  const control = useRef<View>(null);
  const platform = useKeyPlatform();
  const singleKeys = useContext(SingleKeysContext);
  const { anchor, keyShortcuts, tooltip } = useKeyTooltip({
    control: "history",
    keyHints:
      singleKeys === undefined
        ? undefined
        : { keys: { history: [historyKey] }, platform, singleKeys },
    label,
    side: "below",
  });
  // The package Button takes no `aria-keyshortcuts`, so it is set on its
  // element.
  useLayoutEffect(() => {
    const element: unknown = control.current;
    if (!(element instanceof HTMLElement)) return;
    if (keyShortcuts === undefined) element.removeAttribute(shortcuts);
    else element.setAttribute(shortcuts, keyShortcuts);
  }, [keyShortcuts]);
  return (
    <Slot name="history" slotRef={slotRef} className="fo-top-fixed">
      <span {...anchor}>
        <Action
          label={label}
          tone="quiet"
          size="sm"
          icon="history"
          iconOnly
          largeIcon
          heldTooltip
          expanded={open}
          hasPopup="dialog"
          disabled={waiting === true || disabled}
          onPress={onPress}
          testID={testID}
          buttonRef={control}
        />
      </span>
      {tooltip}
    </Slot>
  );
}
