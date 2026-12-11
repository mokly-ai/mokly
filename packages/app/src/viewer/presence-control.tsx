import { useCallback, useLayoutEffect, useRef } from "react";
import type { ReactNode, RefCallback } from "react";
import type { View } from "react-native";

import { Icon } from "../components/icons";
import { useCompact } from "../layout/viewport";

import { MenuPopover, popoverBody } from "./menu-popover";
import { PresenceMenuBody, menuKey } from "./presence-menu";
import type {
  BarPerson,
  MenuActions,
  MenuChoice,
  OpenMenu,
} from "./presence-menu";

/** What the bar's people parts draw and what their controls do. */
export interface PresenceSlotInput {
  /** The other people, in the order in which they arrived. */
  people: readonly BarPerson[];
  /** Whether the live channel reconnects, so the people wait. */
  reconnecting: boolean;
  /** Whom the reader follows, also while that person's tabs are away. */
  following?: BarPerson;
  /**
   * The open menu, which lives above the bar, as More's state does, with
   * what its control shows now.
   */
  menu?: OpenMenu;
  /**
   * Whether a menu of the bar is open: one of the people's, the account
   * menu or More. A menu that closes while another is open leaves focus to it.
   */
  menuOpen: boolean;
  onMenu: (menu: MenuChoice | undefined) => void;
  onGoTo: (id: string) => void;
  onFollow: (id: string) => void;
  onStop: () => void;
}

/** What a control of the people draws its trigger with. */
export interface MenuTrigger {
  open: boolean;
  toggle: () => void;
  /** Takes the element that holds the control. */
  anchor: RefCallback<HTMLElement>;
  /** Takes the control, which takes focus back when its menu closes. */
  control: RefCallback<View>;
}

/**
 * While the people wait: the retry glyph before them, titled Reconnecting,
 * and the same word as a status for assistive technology. A reconnect is
 * brief, so the bar spends no room on the word.
 */
export function ReconnectStatus() {
  return (
    <span className="fo-presence-status" title="Reconnecting">
      <Icon name="retry" size={14} />
      <span className="fo-sr-only" role="status">
        Reconnecting
      </span>
    </span>
  );
}

/**
 * One control of the people and the menu that it opens: a non-modal popover
 * under it on a pointer viewport. On a touch viewport the viewer screen opens
 * the menu as the panel's bottom sheet instead, and the control only reports
 * it open. The menu shows what the control names now, and when a row shows
 * another menu in its place, that menu's first row takes focus. When the
 * control goes while focus is on it or in its menu, `onFocusLost` hears of it.
 */
export function MenuControl({
  input,
  control,
  label,
  trigger,
  onFocusLost,
}: {
  input: PresenceSlotInput;
  control: string;
  label: string;
  trigger: (parts: MenuTrigger) => ReactNode;
  onFocusLost?: () => void;
}) {
  const touch = useCompact();
  const shown = input.menu?.control === control ? input.menu : undefined;
  const choose = (person?: string) =>
    input.onMenu(person === undefined ? { control } : { control, person });
  const actions: MenuActions = {
    onPerson: choose,
    onGoTo: input.onGoTo,
    onFollow: input.onFollow,
  };
  const anchor = useRef<HTMLElement | null>(null);
  const body = useRef<HTMLElement | null>(null);
  const holdAnchor = useCallback((element: HTMLElement | null) => {
    anchor.current = element;
  }, []);
  const holdBody = useCallback((element: HTMLDivElement | null) => {
    body.current = element;
  }, []);
  const lost = useRef(onFocusLost);
  useLayoutEffect(() => {
    lost.current = onFocusLost;
  });
  // The control goes before its elements leave the page, so focus is still
  // where the reader had it.
  useLayoutEffect(
    () => () => {
      const active = anchor.current?.ownerDocument.activeElement;
      if (!active) return;
      if (anchor.current?.contains(active) || body.current?.contains(active))
        lost.current?.();
    },
    [],
  );
  return (
    <MenuPopover
      label={label}
      open={shown !== undefined && !touch}
      another={input.menuOpen && shown === undefined}
      focusKey={shown && menuKey(shown.target)}
      onOpenChange={(open) => input.onMenu(open ? { control } : undefined)}
      trigger={(held) =>
        trigger({
          open: shown !== undefined,
          toggle: () =>
            shown === undefined ? choose() : input.onMenu(undefined),
          anchor: holdAnchor,
          control: held,
        })
      }
    >
      {({ placement, firstRef }) =>
        shown && (
          <PresenceMenuBody
            target={shown.target}
            people={input.people}
            actions={actions}
            firstRef={firstRef}
            bodyRef={holdBody}
            style={popoverBody(placement)}
          />
        )
      }
    </MenuPopover>
  );
}
