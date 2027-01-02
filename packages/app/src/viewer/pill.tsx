import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import { quietOnMutedUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { useMemo, useState } from "react";
import type { PointerEvent, ReactNode } from "react";

import { Action } from "../components/action";
import { Icon } from "../components/icons";

import { useCompactBar } from "./bar-width";
import { compactName } from "./resolution";

/** The kind of reference a pill names, which its leading glyph shows. */
export type ReferenceKind = "branch" | "pullRequest";

/** The size of the pill's glyphs, in px: its leading glyph and its chevron. */
export const glyphSize = 14;

/**
 * What the pill shows of the stage beside the reference: the short SHA of the
 * commit that the stage shows, or none. The pill names no state, no author
 * and no date.
 */
export interface PillStatus {
  sha?: string;
}

/**
 * The pill's accessible name and tooltip: the whole reference and the short
 * SHA, so the name holds every word that the full pill shows.
 */
function pillName(reference: string, status: PillStatus): string {
  return status.sha ? reference + ", " + status.sha : reference;
}

/**
 * The publication pill's frame, as the catalogue draws it: one rounded box
 * on the muted surface with a hairline. Once a read names the reference, the
 * pill holds the one quiet Button that fills it, so the pill is the control the reader presses, and
 * the frame gives the Button's name as its tooltip. The frame scopes the theme
 * in which the Button draws no fill and no focus, and draws the Button's
 * hover, press and focus in its own shape. The Button reports each press,
 * because a held touch or Enter makes no element `:active`, and the frame
 * marks the hover of a mouse or a pen itself, because a tablet's trackpad can
 * hover where the page has no `(hover: hover)`. While
 * nothing names the reference, the pill holds no control: the reference's
 * placeholder, which takes the muted surface itself, so the pill takes the
 * bar's surface.
 */
export function PublicationPill({
  waiting = false,
  pressed = false,
  title,
  children,
}: {
  waiting?: boolean;
  /** Whether the reader presses the Button that fills the pill. */
  pressed?: boolean;
  title?: string;
  children: ReactNode;
}) {
  const theme = useSharedUiTheme();
  const quiet = useMemo(() => quietOnMutedUiTheme(theme), [theme]);
  const [hovered, setHovered] = useState(false);
  // A touch hovers nothing, and ends no hover of a pointer that stays.
  const hover = (next: boolean) => (event: PointerEvent) => {
    if (event.pointerType !== "touch") setHovered(next);
  };
  return (
    <span
      className={
        waiting ? "fo-canvas-pill fo-canvas-pill-waiting" : "fo-canvas-pill"
      }
      data-hovered={hovered || undefined}
      data-pressed={pressed || undefined}
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      title={title}
    >
      {waiting ? (
        children
      ) : (
        <SharedUiThemeProvider theme={quiet}>{children}</SharedUiThemeProvider>
      )}
    </span>
  );
}

/** The pill's leading glyph: the branch or the pull request icon. */
export function PillGlyph({ kind }: { kind: ReferenceKind }) {
  return (
    <span className="fo-canvas-pill-glyph">
      <Icon name={kind} size={glyphSize} />
    </span>
  );
}

/**
 * The reference as the pill draws it, on one line cut with an ellipsis: a
 * branch in regular mono, as a reference reads; a pull request's number in
 * semibold, then its title in sans; and a name that stands in for a
 * reference that no read has reached, such as This build, in sans.
 */
export function PillReference({
  reference,
  kind,
}: {
  reference: string;
  kind?: ReferenceKind;
}) {
  // A pull request's name starts with its number, which never holds a space.
  const space = reference.indexOf(" ");
  const number = space > 0 ? reference.slice(0, space) : reference;
  const branch = kind === "branch";
  return (
    <span className="fo-top-reference">
      {kind === "pullRequest" ? (
        <span className="fo-canvas-pill-name" dir="auto">
          <span className="fo-canvas-pill-number">{number}</span>
          {space > 0 && reference.slice(space)}
        </span>
      ) : (
        <span
          className={
            "fo-canvas-pill-name" + (branch ? " fo-canvas-pill-branch" : "")
          }
          dir="auto"
        >
          {reference}
        </span>
      )}
    </span>
  );
}

/**
 * A thread as the pill draws it: its title in semibold sans, then, in the
 * full pill, a hairline and its branch, or the number of the pull request that
 * the address names, in small muted mono. The reference gives way first where
 * the bar is narrow.
 */
export function PillThread({
  title,
  reference,
}: {
  title: string;
  reference?: string;
}) {
  return (
    <>
      <span className="fo-canvas-pill-name fo-canvas-pill-thread" dir="auto">
        {title}
      </span>
      {reference !== undefined && (
        <span className="fo-canvas-pill-of">
          <span className="fo-canvas-pill-rule" />
          <code className="fo-canvas-pill-of-branch">{reference}</code>
        </span>
      )}
    </>
  );
}

/** The chevron at the end of the pill, the project control's glyph too. */
export function PillChevron() {
  return (
    <span className="fo-canvas-pill-chevron">
      <Icon name="switcher" size={glyphSize} />
    </span>
  );
}

/**
 * The publication pill: the branch or pull request the stage is showing, the
 * short SHA of what the stage shows of it, and the way to another, as one
 * quiet Button that fills the pill and draws its parts as its own content, so
 * a press anywhere on the pill opens the palette's Threads tab. The full pill draws the
 * reference's glyph, the whole reference and the short SHA, which ends with
 * the chevron. The compact pill draws the glyph, the reference's compact name
 * and the chevron. In both, the whole reference and the short SHA are the
 * Button's name and the pill's tooltip, so a part that the bar drops stays in
 * the name. A reference that belongs to a thread shows the thread instead, by
 * its title, and the pill then draws no glyph and no SHA, which its name
 * keeps.
 */
export function PublicationTrigger({
  label,
  kind,
  thread,
  status,
  open,
  onOpen,
}: {
  label: string;
  kind?: ReferenceKind;
  /** The thread that the reference belongs to, and what names it in there. */
  thread?: { title: string; reference: string };
  status: PillStatus;
  open: boolean;
  onOpen: () => void;
}) {
  const compact = useCompactBar();
  const [pressed, setPressed] = useState(false);
  const name = thread
    ? thread.title + ", " + pillName(thread.reference, status)
    : pillName(label, status);
  return (
    <PublicationPill pressed={pressed} title={name}>
      <Action
        label={name}
        tone="quiet"
        size="sm"
        block
        expanded={open}
        hasPopup="dialog"
        onPress={onOpen}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        testID="viewer-publication"
        content={
          <span className="fo-canvas-pill-content">
            {thread ? (
              <>
                <PillThread
                  title={thread.title}
                  reference={compact ? undefined : thread.reference}
                />
                <PillChevron />
              </>
            ) : (
              <>
                {kind && <PillGlyph kind={kind} />}
                <PillReference
                  reference={compact ? compactName(label) : label}
                  kind={kind}
                />
                {compact ? (
                  <PillChevron />
                ) : (
                  <PublicationMeta status={status} />
                )}
              </>
            )}
          </span>
        }
      />
    </PublicationPill>
  );
}

/**
 * What the full pill shows after its reference: a hairline and the short SHA
 * in mono, where the stage shows a commit, and the chevron at the pill's end.
 * The reference leads, so the pill names what the reader recognizes and the
 * commit stays secondary. The compact pill draws none of it.
 */
export function PublicationMeta({ status }: { status: PillStatus }) {
  return (
    <span className="fo-top-state">
      {status.sha && <span className="fo-canvas-pill-rule" />}
      {status.sha && <code className="mono-value">{status.sha}</code>}
      <PillChevron />
    </span>
  );
}
