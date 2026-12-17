import type { ReactNode, RefObject } from "react";

import { useCompact } from "../layout/viewport";

import { BarAction } from "./chrome";
import { MenuBody } from "./menu-list";
import { MenuPopover, popoverBody } from "./menu-popover";
import { ViewerPanel } from "./panel";

/**
 * The compact bar's one menu, whatever rows it holds. On a pointer viewport
 * it opens as a non-modal popover under its trigger; on a touch viewport the
 * screen opens `MoreSheetFrame` instead, and the trigger only reports it
 * open. The trigger keeps the `more` slot name, which the fallback-to-package
 * handoff and the focus return to More both read. `first` is the row that
 * the menu opens on.
 */
export function MoreMenuFrame({
  open,
  another,
  onOpenChange,
  slotRef,
  first,
  children,
}: {
  open: boolean;
  /** Whether another menu of the bar is open in this one's place. */
  another: boolean;
  onOpenChange: (open: boolean) => void;
  slotRef: RefObject<HTMLSpanElement | null>;
  first: string;
  children: ReactNode;
}) {
  const touch = useCompact();
  return (
    <MenuPopover
      label="More"
      open={open && !touch}
      another={another}
      onOpenChange={onOpenChange}
      trigger={(control) => (
        <BarAction
          label="More"
          testID="viewer-more"
          open={open}
          popup="menu"
          chevron
          onPress={() => onOpenChange(!open)}
          slot="more"
          slotRef={slotRef}
          buttonRef={control}
        />
      )}
    >
      {({ placement, firstRef }) => (
        <MenuBody
          first={first}
          firstRef={firstRef}
          className="fo-canvas-menu-body"
          style={popoverBody(placement)}
        >
          {children}
        </MenuBody>
      )}
    </MenuPopover>
  );
}

/**
 * More on a touch viewport: the registered panel's bottom sheet, titled More,
 * with Close, over the inert viewer. It takes the document's `main` landmark
 * and `h1` exactly as a panel does, and each of its rows is a 44px target.
 */
export function MoreSheetFrame({
  onClose,
  first,
  children,
}: {
  onClose: () => void;
  first: string;
  children: ReactNode;
}) {
  return (
    <ViewerPanel id="more" title="More" onClose={onClose}>
      <MenuBody
        first={first}
        className="fo-canvas-menu-body fo-canvas-menu-sheet"
      >
        {children}
      </MenuBody>
    </ViewerPanel>
  );
}
