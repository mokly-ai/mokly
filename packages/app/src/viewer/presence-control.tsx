import { Popover } from "@firna/ui/popover";
import { useRef } from "react";
import type { ReactNode } from "react";

import { Icon } from "../components/icons";
import { useCompact } from "../layout/viewport";

import { menuPopover, popoverBody } from "./account-menu";
import { PresenceMenuBody } from "./presence-menu";
import type {
  BarPerson,
  MenuActions,
  MenuTarget,
  OpenMenu,
} from "./presence-menu";

/** What the bar's people parts draw and what their controls do. */
export interface PresenceSlotInput {
  /** The other people, in the order in which they arrived. */
  people: readonly BarPerson[];
  /** Whether the live channel reconnects, so the people wait. */
  reconnecting: boolean;
  following?: BarPerson;
  /** The open menu, which lives above the bar, as More's state does. */
  menu?: OpenMenu;
  onMenu: (menu: OpenMenu | undefined) => void;
  onGoTo: (id: string) => void;
  onFollow: (id: string) => void;
  onStop: () => void;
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
 * it open.
 */
export function MenuControl({
  input,
  control,
  target,
  label,
  trigger,
}: {
  input: PresenceSlotInput;
  control: string;
  target: MenuTarget;
  label: string;
  trigger: (open: boolean, toggle: () => void) => ReactNode;
}) {
  const touch = useCompact();
  const first = useRef<HTMLElement | null>(null);
  const shown = input.menu?.control === control ? input.menu : undefined;
  const show = (next: MenuTarget | undefined) =>
    input.onMenu(next && { control, target: next });
  const actions: MenuActions = {
    onShow: show,
    onGoTo: input.onGoTo,
    onFollow: input.onFollow,
  };
  return (
    <Popover
      {...menuPopover}
      label={label}
      open={shown !== undefined && !touch}
      onOpenChange={(open) => show(open ? target : undefined)}
      initialFocusRef={first}
      trigger={() =>
        trigger(shown !== undefined, () =>
          show(shown === undefined ? target : undefined),
        )
      }
    >
      {({ placement }) =>
        shown && (
          <PresenceMenuBody
            target={shown.target}
            people={input.people}
            actions={actions}
            firstRef={first}
            style={popoverBody(placement)}
          />
        )
      }
    </Popover>
  );
}
