import { SkeletonCircle } from "@firna/ui/skeleton";
import { SharedUiThemeProvider, useSharedUiTheme } from "@firna/ui/theme";
import {
  quietOnMutedUiTheme,
  stateMarkColor,
} from "@mokly-cloud/tokens/shared-ui-theme";
import type { ReactNode } from "react";

import { sandboxTones } from "../../../fixtures/agent-session";
import type { SandboxState } from "../../../fixtures/agent-session";
import type { PublicationState } from "../../../fixtures/publications";
import { publicationTones } from "../../../fixtures/publications";
import { AgentGlyph } from "../agent-icons";
import { Icon, icons } from "../icons";
import type { IconName } from "../icons";

import type { SlotBar } from "./published-bar";

/**
 * The kind of reference a pill names, which its leading glyph shows: a
 * branch, a pull request, or a member's connected machine, which only the
 * machine-place review draws.
 */
export type ReferenceKind = "branch" | "pullRequest" | "machine";

/** What a pill says the stage shows: a publication, or a branch's sandbox. */
export type PillShows = PublicationState | SandboxState;

/** The status tone of each state that a pill names. */
const pillTones = {
  ...publicationTones,
  ...sandboxTones,
} as const satisfies Record<
  PillShows,
  "neutral" | "success" | "warning" | "danger"
>;

/** The size of the pill's glyphs, in px: its leading glyph and chevron. */
const glyphSize = 14;

/** The size of a state mark, in px, as the application draws it. */
const stateMarkSize = 12;

/**
 * The mark each state takes in the pill: a check for ready, a clock for
 * publishing, an alert for failed and a dash for none. A sandbox's state
 * takes the mark of the publication state with the same meaning and tone:
 * Live shows screens as Ready does, Starting waits as Publishing does, and
 * Paused shows nothing new as none does. Each state's mark differs from the
 * marks of the other states of its kind, so the pill never says a state by
 * its colour alone.
 */
const stateMarks = {
  ready: "ready",
  publishing: "pending",
  failed: "problem",
  none: "absent",
  live: "ready",
  starting: "pending",
  paused: "absent",
} as const satisfies Record<PillShows, IconName>;

/**
 * What the pill says of a publication or a branch's sandbox, with a pull
 * request's author.
 */
export interface PillMeta {
  /** The state, once a read gives it; none while the read runs. */
  state?: PillShows;
  detail: string;
  sha?: string;
  /** The pull request's author, who leads the state's phrase. */
  author?: string;
}

/** The state's words, led by a pull request's author. */
function attributedDetail(meta: PillMeta): string {
  return meta.author ? meta.author + " · " + meta.detail : meta.detail;
}

/**
 * The words the full pill shows after the state's mark. A ready
 * publication's check stands for Ready, so the pill shows only a pull
 * request's author, as the application does. Every other state shows its
 * words.
 */
function shownWords(meta: PillMeta): string | undefined {
  return meta.state === "ready" ? meta.author : attributedDetail(meta);
}

/**
 * The pill's accessible name and tooltip: the whole reference, the state's
 * words and the short SHA, in the order the full pill shows them. The
 * compact pill and a narrower bar show fewer of them, and a ready pill shows
 * its state as a mark, so the name holds every word that the pill can show.
 */
export function pillName(reference: string, meta: PillMeta): string {
  return [reference, attributedDetail(meta), meta.sha]
    .filter((part) => part !== undefined && part !== "")
    .join(", ");
}

/**
 * The publication pill's frame: one rounded box on the muted surface with a
 * hairline. Once a read names the reference, the pill holds one quiet
 * registered Button that fills it, so
 * the pill is the control the reader presses, and the frame gives the
 * Button's name as its tooltip. The Button stands on the muted surface, so
 * the frame scopes the theme whose hover and press washes darken that
 * surface, as the application's does; a static drawing draws no hover, so
 * its pill keeps its look at rest. While a read decides the reference, the
 * pill holds no control: the reference's placeholder, which takes the muted
 * surface itself, so the pill takes the bar's surface. A desktop drawing
 * draws one pill for each composition, which carries the composition's class.
 */
export function Pill({
  waiting = false,
  part,
  title,
  children,
}: {
  waiting?: boolean;
  part?: SlotBar["part"];
  title?: string;
  children: ReactNode;
}) {
  const quiet = quietOnMutedUiTheme(useSharedUiTheme());
  return (
    <span
      className={["fo-canvas-pill", waiting && "fo-canvas-pill-waiting", part]
        .filter(Boolean)
        .join(" ")}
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

/**
 * The pill's leading glyph: the branch or the pull request icon, or the
 * agents panel's machine glyph.
 */
export function PillGlyph({ kind }: { kind: ReferenceKind }) {
  return (
    <span className="fo-canvas-pill-glyph">
      {kind === "machine" ? (
        <AgentGlyph name="machine" size={glyphSize} />
      ) : (
        <Icon name={kind} size={glyphSize} />
      )}
    </span>
  );
}

/**
 * The reference as the pill draws it, on one line cut with an ellipsis: a
 * branch in regular mono, as a reference reads; a pull request's number in
 * semibold, then its title in sans; and a name that stands in for a
 * reference, such as This build, in sans.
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
  // A machine's label reads in mono, as a branch does.
  const branch = kind === "branch" || kind === "machine";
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
 * The state's mark, in the colour of the state's status dot and drawn with a
 * heavier stroke than a chrome glyph so that its colour reads at its small
 * size, or the mark's placeholder at its own size while a read decides the
 * state. It is decorative: the pill's name says the state in words.
 */
function PillMark({ state }: { state?: PillShows }) {
  const theme = useSharedUiTheme();
  if (state === undefined) return <WaitingMark />;
  const Glyph = icons[stateMarks[state]];
  return (
    <span className="fo-state-mark" aria-hidden="true">
      <Glyph
        size={stateMarkSize}
        strokeWidth={2}
        color={stateMarkColor(theme, pillTones[state])}
        aria-hidden
      />
    </span>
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

/**
 * The compact pill's state mark, which stands for the state that the compact
 * pill leaves out, or its placeholder while a read decides that state. A
 * waiting pill in a desktop drawing serves both compositions, so there the
 * mark carries the class that shows it in the compact bar only.
 */
export function PillMarkSlot({
  state,
  part,
}: {
  /** The publication's or the sandbox's state, once a read gives it. */
  state?: PillShows;
  part?: SlotBar["part"];
}) {
  return (
    <span
      className={
        part === undefined
          ? "fo-canvas-pill-mark"
          : "fo-canvas-pill-mark " + part
      }
    >
      <PillMark state={state} />
    </span>
  );
}

/**
 * What the full pill says after its reference: a hairline, the state's
 * mark, the state's words unless the mark stands for them, the short SHA in
 * mono and the chevron at the pill's end. The compact pill leaves it
 * out and draws its chevron after the reference.
 */
export function PillState({ meta }: { meta: PillMeta }) {
  const words = shownWords(meta);
  return (
    <span className="fo-top-state">
      <span className="fo-canvas-pill-rule" />
      <PillMark state={meta.state} />
      {words && <span className="fo-top-state-detail">{words}</span>}
      {meta.sha && <code className="mono-value">{meta.sha}</code>}
      <PillChevron />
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
