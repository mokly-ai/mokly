import type { DropdownPlacement } from "@firna/ui/dropdown";
import { Popover } from "@firna/ui/popover";
import { useCallback, useLayoutEffect, useRef } from "react";
import type {
  ComponentProps,
  CSSProperties,
  ReactNode,
  RefCallback,
  RefObject,
} from "react";
import type { View } from "react-native";

import { giveFocus, inFrame, showsRing } from "./focus";

/**
 * Where the bar's menus open on a pointer viewport: a 260px non-modal popover
 * in the package's menu chrome, end-aligned 6px below its trigger, which is
 * the package's own gutter.
 */
export const menuPopover = {
  align: "end",
  minWidth: 260,
  maxWidth: 260,
  maxHeight: 560,
} as const;

/** Where a menu opens under its trigger, and how wide it is. */
export type MenuPlace = Pick<
  ComponentProps<typeof Popover>,
  "align" | "minWidth" | "maxWidth" | "maxHeight"
>;

/** The popover surface's padding and border, above and below, in px. */
const surfaceInset = 14;

/** The popover's rows scroll within the room the placement leaves them. */
export function popoverBody(placement: DropdownPlacement): CSSProperties {
  return { maxHeight: placement.maxHeight - surfaceInset };
}

/** What a menu draws in its surface with. */
export interface MenuSurface {
  placement: DropdownPlacement;
  /**
   * Receives the element that takes focus as the menu opens and as it shows
   * another menu in its place: its first row, or the body of a menu that
   * holds no row.
   */
  firstRef: RefObject<HTMLElement | null>;
}

/**
 * Focus the menu's first row as its surface mounts, and each time `focusKey`
 * says that the menu shows another menu in its place. The rows attach before
 * this effect runs, and the surface takes its place before the first paint,
 * so the row takes focus without a timer and without a scroll.
 */
function OpenFocus({
  firstRef,
  focusKey,
  children,
}: {
  firstRef: RefObject<HTMLElement | null>;
  focusKey: string;
  children: ReactNode;
}) {
  useLayoutEffect(() => {
    firstRef.current?.focus({ preventScroll: true });
  }, [firstRef, focusKey]);
  return children;
}

/**
 * One menu of the viewer: the account menu, More, the cloud machine's
 * status, a menu of the people, or a thread's, as a non-modal popover under
 * its trigger. Firna places it and
 * dismisses it on Escape and on a press outside; the bar's one open menu
 * decides `open`. The menu owns its focus in place of Firna's, which would
 * record whatever has focus when its surface mounts, also a row that the
 * menu focused or the trigger of a menu that closed: as the menu opens, its
 * first row takes focus, and when it closes, focus goes back to the menu's
 * own trigger, which draws its ring only when the reader opened the menu from
 * the keyboard. A menu that closes because `another` opens in its place gives
 * no focus back, so focus stays where the reader opened that menu, and one
 * that a press in a preview frame closes leaves the focus in that frame.
 */
export function MenuPopover({
  label,
  open,
  another,
  focusKey = "",
  onOpenChange,
  place = menuPopover,
  trigger,
  children,
}: {
  /** The name of the popover's surface. */
  label: string;
  open: boolean;
  /** Whether another menu of the bar is open in this one's place. */
  another: boolean;
  /** What the menu shows; a change while it is open focuses its first row. */
  focusKey?: string;
  onOpenChange: (open: boolean) => void;
  /** Where the menu opens; the place of the bar's menus without it. */
  place?: MenuPlace;
  /** Draws the trigger; `control` takes the control that focus returns to. */
  trigger: (control: RefCallback<View>) => ReactNode;
  children: (surface: MenuSurface) => ReactNode;
}) {
  const control = useRef<View | null>(null);
  const first = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const ring = useRef(true);
  const holdControl = useCallback((view: View | null) => {
    control.current = view;
  }, []);
  useLayoutEffect(() => {
    const opened = !wasOpen.current && open;
    const closed = wasOpen.current && !open;
    wasOpen.current = open;
    // A row that a script focuses shows a ring only after the keyboard's use.
    if (opened) ring.current = showsRing(document.activeElement);
    const trigger: unknown = control.current;
    if (closed && !another && !inFrame() && trigger instanceof HTMLElement)
      giveFocus(trigger, ring.current);
  }, [open, another]);
  return (
    <Popover
      {...place}
      label={label}
      open={open}
      onOpenChange={onOpenChange}
      manageFocus={false}
      trigger={() => trigger(holdControl)}
    >
      {({ placement }) =>
        open && (
          <OpenFocus firstRef={first} focusKey={focusKey}>
            {children({ placement, firstRef: first })}
          </OpenFocus>
        )
      }
    </Popover>
  );
}
