import { SkeletonCircle } from "@firna/ui/skeleton";
import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import { quietOnMutedUiTheme } from "@mokly-cloud/tokens/shared-ui-theme";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { Action } from "../components/action";
import { StateMark, stateMarkSize } from "../components/controls";
import { Icon } from "../components/icons";
import type { IconName } from "../components/icons";

import { sandboxMarks, sandboxTones } from "./agent/pill-state";
import type { SandboxState } from "./agent/pill-state";
import { useCompactBar } from "./bar-width";
import type { PublicationState } from "./resolution";
import { publicationTones } from "./resolution";

/** The kind of reference a pill names, which its leading glyph shows. */
export type ReferenceKind = "branch" | "pullRequest";

/** What a pill says the stage shows: a publication, or a branch's sandbox. */
export type PillShows = PublicationState | SandboxState;

/** The status tone of each state that a pill names, in its mark. */
const pillTones = { ...publicationTones, ...sandboxTones } as const;

/** The size of the pill's glyphs, in px: its leading glyph and its chevron. */
const glyphSize = 14;

/**
 * The mark each state takes in the pill: a check for ready, a clock for
 * publishing, an alert for failed and a dash for none, and the same shapes
 * for a sandbox's states. Each state's mark differs from the marks of the
 * other states of its kind, so the pill never says a state by its colour
 * alone.
 */
const stateMarks = {
  ready: "ready",
  publishing: "pending",
  failed: "problem",
  none: "absent",
  ...sandboxMarks,
} as const satisfies Record<PillShows, IconName>;

/**
 * The state's mark, in the state's tone, or the mark's placeholder at its own
 * size while a read decides the state.
 */
function PillMark({ state }: { state?: PillShows }) {
  return state === undefined ? (
    <WaitingMark />
  ) : (
    <StateMark tone={pillTones[state]} icon={stateMarks[state]} />
  );
}

/** The state mark's placeholder, at the mark's own size. */
export function WaitingMark() {
  return (
    <span className="fo-state-mark" aria-hidden="true">
      <SkeletonCircle diameter={stateMarkSize} />
    </span>
  );
}

/** What the pill says about the publication or build the stage shows. */
export interface PillStatus {
  /** The state, once a read gives it; none while the read runs. */
  state?: PillShows;
  /** The state in words, such as Ready or Publishing now. */
  detail: string;
  /** A pull request's author, who leads the state's words. */
  author?: string;
  sha?: string;
}

/** The state's words, led by a pull request's author. */
function attributedDetail(status: PillStatus): string {
  return status.author ? status.author + " · " + status.detail : status.detail;
}

/**
 * The words the full pill shows after the state's mark. A ready
 * publication's check stands for Ready, so the pill shows only a pull
 * request's author. Every other state shows its words.
 */
function shownWords(status: PillStatus): string | undefined {
  return status.state === "ready" ? status.author : attributedDetail(status);
}

/**
 * The pill's accessible name and tooltip: the whole reference, the state's
 * words and the short SHA, in the order the full pill shows them. The
 * compact pill and a narrower bar show fewer of them, and a ready pill shows
 * its state as a mark, so the name holds every word that the pill can show.
 */
function pillName(reference: string, status: PillStatus): string {
  return [reference, attributedDetail(status), status.sha]
    .filter((part) => part !== undefined && part !== "")
    .join(", ");
}

/**
 * The publication pill's frame, as the catalogue draws it: one rounded box
 * on the muted surface with a hairline. Once a read names the reference, the
 * pill holds the one quiet Button that fills it, so the pill is the control the reader presses, and
 * the frame gives the Button's name as its tooltip. The Button stands on the
 * muted surface, so the frame scopes the theme whose hover and press washes
 * darken that surface; the frame's own hairline darkens with the hover. While
 * nothing names the reference, the pill holds no control: the reference's
 * placeholder, which takes the muted surface itself, so the pill takes the
 * bar's surface.
 */
export function PublicationPill({
  waiting = false,
  title,
  children,
}: {
  waiting?: boolean;
  title?: string;
  children: ReactNode;
}) {
  const theme = useSharedUiTheme();
  const quiet = useMemo(() => quietOnMutedUiTheme(theme), [theme]);
  return (
    <span
      className={
        waiting ? "fo-canvas-pill fo-canvas-pill-waiting" : "fo-canvas-pill"
      }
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
 * The compact pill's state mark, which stands for the state that the compact
 * pill leaves out, or its placeholder while a read decides that state.
 */
export function PillMarkSlot({ state }: { state?: PillShows }) {
  return (
    <span className="fo-canvas-pill-mark">
      <PillMark state={state} />
    </span>
  );
}

/** The chevron at the end of the pill, the switcher's glyph. */
export function PillChevron() {
  return (
    <span className="fo-canvas-pill-chevron">
      <Icon name="switcher" size={glyphSize} />
    </span>
  );
}

/**
 * The compact bar's name for a reference: a pull request's number, or the
 * last segment of a branch.
 */
function compactName(label: string): string {
  const slash = label.lastIndexOf("/");
  const space = label.indexOf(" ");
  if (label.startsWith("#") && space > 0) return label.slice(0, space);
  return slash >= 0 ? label.slice(slash + 1) : label;
}

/**
 * The publication pill: the branch or pull request the stage is showing, what
 * the stage shows of it, and the way to another, as one quiet Button that
 * fills the pill and draws its parts as its own content, so a press anywhere
 * on the pill opens the switcher. The full pill draws the reference's glyph,
 * the whole reference and the publication's state, which ends with the
 * chevron. The compact pill draws the state mark, the glyph, the reference's
 * compact name and the chevron, and leaves the state's words out. In both, the
 * whole reference, the state's words and the short SHA are the Button's name
 * and the pill's tooltip, so a part that the bar drops stays in the name,
 * and so does the word for a state that only the mark shows.
 */
export function PublicationTrigger({
  label,
  kind,
  status,
  open,
  onOpen,
}: {
  label: string;
  kind?: ReferenceKind;
  status: PillStatus;
  open: boolean;
  onOpen: () => void;
}) {
  const compact = useCompactBar();
  const name = pillName(label, status);
  return (
    <PublicationPill title={name}>
      <Action
        label={name}
        tone="quiet"
        size="sm"
        block
        expanded={open}
        hasPopup="dialog"
        onPress={onOpen}
        testID="viewer-publication"
        content={
          <span className="fo-canvas-pill-content">
            {compact && <PillMarkSlot state={status.state} />}
            {kind && <PillGlyph kind={kind} />}
            <PillReference
              reference={compact ? compactName(label) : label}
              kind={kind}
            />
            {compact ? <PillChevron /> : <PublicationMeta status={status} />}
          </span>
        }
      />
    </PublicationPill>
  );
}

/**
 * What the full pill says about the publication the stage is showing, after
 * its reference: a hairline, the state's mark, the state's words unless the
 * mark stands for them, the short SHA in mono and the chevron at the pill's
 * end.
 * The reference leads, so the pill names what the reader recognizes and the
 * publication's own identity stays secondary. The compact pill draws none of
 * it. While nothing names the reference, it stands beside the reference's
 * placeholder.
 */
export function PublicationMeta({ status }: { status: PillStatus }) {
  const words = shownWords(status);
  return (
    <span className="fo-top-state" data-mkc-publication-state={status.state}>
      <span className="fo-canvas-pill-rule" />
      <PillMark state={status.state} />
      {words && <span className="fo-top-state-detail">{words}</span>}
      {status.sha && <code className="mono-value">{status.sha}</code>}
      <PillChevron />
    </span>
  );
}
