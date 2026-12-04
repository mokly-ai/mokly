import { buttonHeight } from "@firna/ui/button";
import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import { quietOnMutedUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import type { ReactNode } from "react";

import "../../../../styles/product/viewer-new-branch.css";
import { touchTarget } from "../../../components/button";
import { newBranchCopy } from "../../../fixtures/agent-copy";
import { useMockupRenderContext } from "../../../render-context";
import { Action } from "../page-parts";
import { ControlPlaceholder } from "../placeholders";

import type { SlotBar } from "./published-bar";

/** The drawing of the New branch dialog, which the cloud's own bar opens. */
export const newBranchPath = "product/viewer/standalone/agent/new-branch";

/**
 * New branch: the + joined to the right of the branch selector, which opens
 * the New branch dialog. It is the quiet registered Button with the + alone,
 * named and titled New branch, in a frame of the pill's own look on the
 * muted surface, whose theme gives the Button the pill's hover and press
 * washes, so the pill and the + share one hairline, as
 * `viewer-new-branch.css` draws them. A reader who can start a branch sees
 * it, in the ready viewer's bar and in the cloud's own bar alike. Each
 * composition keeps its own instance key. The cloud's own bar leads to the
 * dialog's drawing, as its other controls lead to theirs. A published slot
 * opens no catalogue entry, so there the control leads nowhere, as the pill
 * does.
 */
// status: "ahead" (agent sessions)
function NewBranchTrigger({ bar, to }: { bar: SlotBar; to?: string }) {
  const quiet = quietOnMutedUiTheme(useSharedUiTheme());
  return (
    <span className="fo-new-branch-frame">
      <SharedUiThemeProvider theme={quiet}>
        <Action
          instance={
            bar.compact ? "viewer-new-branch-compact" : "viewer-new-branch"
          }
          label={newBranchCopy.title}
          icon="start"
          iconOnly
          tone="quiet"
          size="sm"
          singleLine
          {...(to === undefined ? {} : { to })}
        />
      </SharedUiThemeProvider>
    </span>
  );
}

/**
 * The publication pill of one bar composition with New branch's + joined
 * to its end, where the reader can start a branch, or the pill alone. The
 * join carries the composition's class, so the bar shows the + only with
 * its own pill.
 */
export function JoinedPill({
  bar,
  newBranch,
  to,
  children,
}: {
  bar: SlotBar;
  newBranch: boolean;
  /** The catalogue entry that the + opens. A published slot opens none. */
  to?: string;
  /** The publication pill. */
  children: ReactNode;
}) {
  if (!newBranch) return children;
  return (
    <span
      className={
        bar.part === undefined ? "fo-pill-join" : "fo-pill-join " + bar.part
      }
    >
      {children}
      <NewBranchTrigger bar={bar} {...(to === undefined ? {} : { to })} />
    </span>
  );
}

/**
 * A waiting pill with New branch's + in its waiting form joined to its end.
 * While a read decides the pill, it decides the + too: the project read
 * decides whether the reader can start a branch, and the publication read
 * which branch the dialog starts from. So the +'s frame holds a placeholder
 * of the Button's own box, hidden from assistive technology like every
 * placeholder, and takes the bar's surface, as the waiting pill does. One
 * waiting pill serves both compositions, and so does its +.
 */
export function JoinedWaitingPill({
  newBranch,
  children,
}: {
  newBranch: boolean;
  /** The waiting publication pill. */
  children: ReactNode;
}) {
  const { viewport } = useMockupRenderContext();
  // The icon-only Button is square, and a phone keeps its touch target.
  const side =
    viewport === "mobile"
      ? Math.max(buttonHeight("sm"), touchTarget)
      : buttonHeight("sm");
  if (!newBranch) return children;
  return (
    <span className="fo-pill-join">
      {children}
      <span className="fo-new-branch-frame fo-new-branch-waiting">
        <ControlPlaceholder size="sm" width={side} />
      </span>
    </span>
  );
}
