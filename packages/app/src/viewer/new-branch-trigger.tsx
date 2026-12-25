import { buttonHeight } from "@firna/ui/button";
import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import { quietOnMutedUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { useMemo } from "react";
import type { ReactNode, RefObject } from "react";

import { Action, touchTarget } from "../components/action";
import { ControlPlaceholder } from "../components/placeholders";
import { useCompact } from "../layout/viewport";

import { newBranchCopy } from "./panels/new-branch-copy";
import { useViewerSlotSource } from "./slot-source";

/**
 * What the bar draws of New branch's +: nothing for a reader who cannot start
 * an agent branch, its waiting form while a read decides whether the reader
 * can, or the + itself, which opens the New branch dialog.
 */
export type NewBranchPlace =
  | { kind: "hidden" }
  | { kind: "waiting" }
  | {
      kind: "shown";
      open: boolean;
      onOpen: () => void;
      slotRef?: RefObject<HTMLSpanElement | null>;
    };

/**
 * New branch: the quiet Button with the + alone, named and titled New branch,
 * in a frame of the pill's own look on the muted surface, whose theme gives
 * the Button the pill's hover and press washes and leaves its focus to the
 * frame, so the pill and the + share one hairline, as the shared
 * `viewer-new-branch.css` draws them. The frame is the + slot, which a
 * dismissed dialog returns focus to, and which a press that begins on the
 * cloud's own bar finishes on.
 */
function NewBranchTrigger({
  open,
  onOpen,
  slotRef,
}: Extract<NewBranchPlace, { kind: "shown" }>) {
  const theme = useSharedUiTheme();
  const quiet = useMemo(() => quietOnMutedUiTheme(theme), [theme]);
  const source = useViewerSlotSource();
  return (
    <span
      className="fo-new-branch-frame"
      data-mkc-viewer-slot="newBranch"
      data-mkc-viewer-source={source}
      ref={slotRef}
    >
      <SharedUiThemeProvider theme={quiet}>
        <Action
          label={newBranchCopy.title}
          icon="start"
          iconOnly
          tone="quiet"
          size="sm"
          singleLine
          expanded={open}
          hasPopup="dialog"
          onPress={onOpen}
          testID="viewer-new-branch"
        />
      </SharedUiThemeProvider>
    </span>
  );
}

/**
 * The + while a read decides whether the reader can start a branch: its frame
 * holds a placeholder of the Button's own box, hidden from assistive
 * technology like every placeholder, and takes the bar's surface, as the
 * waiting pill does.
 */
function NewBranchWait() {
  const compact = useCompact();
  // The icon-only Button is square, and a compact surface keeps its touch
  // target.
  const side = compact
    ? Math.max(buttonHeight("sm"), touchTarget)
    : buttonHeight("sm");
  return (
    <span className="fo-new-branch-frame fo-new-branch-waiting">
      <ControlPlaceholder size="sm" width={side} />
    </span>
  );
}

/**
 * The publication pill with New branch's + joined to its end, where the
 * reader can start a branch, or the pill alone. Both compositions of the bar
 * draw the join in the same place, so a change of composition keeps the +
 * mounted, with any focus it holds.
 */
export function JoinedPill({
  newBranch,
  children,
}: {
  newBranch: NewBranchPlace;
  /** The publication pill. */
  children: ReactNode;
}) {
  if (newBranch.kind === "hidden") return children;
  return (
    <span className="fo-pill-join">
      {children}
      {newBranch.kind === "waiting" ? (
        <NewBranchWait />
      ) : (
        <NewBranchTrigger {...newBranch} />
      )}
    </span>
  );
}
