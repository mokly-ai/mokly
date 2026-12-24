import { createContext, useContext } from "react";

import { KeyTooltip } from "@mokly/ui/key-tooltip";

import { Action } from "../page-parts";

/**
 * The bar's actions that the fallback bar and the published slots share. Each
 * is the registered Button through `Action`, compact and on one line, with
 * the same instance key in both bars, so it stays the button that the
 * application draws. Each takes the catalogue entry it opens, which a
 * published slot leaves out, and `disabled` while the route reads the project.
 */
interface BarActionProps {
  /** The catalogue entry the action opens. A published slot opens none. */
  to?: string;
  disabled?: boolean;
}

/** Whether the drawing's pointer hovers History, which shows its key tooltip. */
export const HistoryHovered = createContext(false);

/**
 * History: the quiet Button that draws History's clock alone at the large
 * icon size, named by its label. The app shows the control's key tooltip on
 * hover and on keyboard focus, which `HistoryHovered` draws below it. A drawing at
 * rest gives the name as the Button's title instead, because it runs no
 * script.
 */
export function HistoryTrigger({ to, disabled = false }: BarActionProps) {
  const hovered = useContext(HistoryHovered);
  const action = (
    <Action
      instance="viewer-history"
      label="History"
      icon="history"
      iconOnly
      largeIcon
      tone="quiet"
      size="sm"
      singleLine
      to={to}
      disabled={disabled}
    />
  );
  return hovered ? (
    <span className="fo-history-hovered">
      {action}
      <KeyTooltip
        keyName="Shift+h"
        label="History"
        platform="apple"
        side="below"
      />
    </span>
  ) : (
    action
  );
}

/**
 * Share: the signal fill where it is the screen's one primary action, and the
 * secondary tone where a panel, a sheet or a stage card owns that action.
 */
export function ShareTrigger({
  tone,
  to,
  disabled = false,
}: BarActionProps & { tone: "primary" | "secondary" }) {
  return (
    <Action
      instance="viewer-share"
      label="Share"
      tone={tone}
      size="sm"
      singleLine
      to={to}
      disabled={disabled}
    />
  );
}

/** More, the compact bar's one menu: the quiet Button with its chevron. */
export function MoreTrigger({ to, disabled = false }: BarActionProps) {
  return (
    <Action
      instance="viewer-more"
      label="More"
      tone="quiet"
      size="sm"
      chevron
      singleLine
      to={to}
      disabled={disabled}
    />
  );
}
