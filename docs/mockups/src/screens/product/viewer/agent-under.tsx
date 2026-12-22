import { AgentAside } from "@mokly/ui/agent-notices";

import { agentCopy } from "../../../fixtures/agent-copy";
import type { LoginScope } from "../../../fixtures/agent-logins";

import {
  CreditNotice,
  LimitRefusal,
  RunsLine,
  SkippedLoginNotice,
} from "./agent-notices";
import type { CreditLine } from "./agent-notices";
import { SessionComposer } from "./agent-session-composer";
import type { ComposerState } from "./agent-session-composer";
import { StopNoticeBlock } from "./agent-stop-notices";
import type { StopNotice } from "./agent-stop-notices";

/**
 * What stands under the log of the Agent tab, by its kind, which also
 * decides the height of the tab's sheet on a phone:
 *
 * - `composer`: the reader's own composer, with the line of a skipped login
 *   and the credit line over it, or on a branch that Mokly did not make the
 *   line that its first message starts a new branch from `startsFrom`, or
 *   on another branch the line that Claude works on `worksOn`.
 * - `notice`: a notice that stops the next message, in place of the
 *   reader's composer.
 * - `limit`: the refusal of the reader's message at the workspace's limit,
 *   around the composer that keeps the message.
 * - `runs`: the line that names the starter of a session that the reader
 *   follows, with the sign-in notice over it while Mokly cannot use the
 *   reader's GitHub token.
 * - `none`: nothing, as under the Team card or "No sessions on this branch".
 */
export type UnderLog =
  | {
      kind: "composer";
      composer?: ComposerState;
      skipped?: LoginScope;
      credits?: CreditLine;
      startsFrom?: string;
      worksOn?: string;
    }
  | { kind: "notice"; notice: StopNotice }
  | { kind: "limit"; message: string }
  | { kind: "runs"; starter: string; signIn?: boolean }
  | { kind: "none" };

/** The reader's own composer at rest, with nothing over it. */
export const composerAtRest: UnderLog = { kind: "composer" };

/**
 * The same composer with its Send disabled while its field is blank, as the
 * app draws it, for a drawing that may draw a disabled action: an empty or a
 * loading state, or a read that runs.
 */
export const blankComposerAtRest: UnderLog = {
  kind: "composer",
  composer: { sendFollowsText: true },
};

/** The sign-in notice in place of the reader's composer. */
export const signInInPlace: UnderLog = {
  kind: "notice",
  notice: { kind: "sign-in" },
};

/**
 * Whether a phone opens the tab's sheet at its expanded height: only while
 * a notice or a refusal takes the place of the reader's own composer, or
 * stands around it. A line, also a notice over the line of another
 * member's session, keeps the compact height, so the stage stays in view
 * while a turn changes the screens.
 */
export function expandsSheet(under: UnderLog): boolean {
  return under.kind === "notice" || under.kind === "limit";
}

/** What stands under the log, in order from the top. */
export function UnderLogParts({ under }: { under: UnderLog }) {
  switch (under.kind) {
    case "composer":
      return (
        <>
          {under.skipped && <SkippedLoginNotice login={under.skipped} />}
          {under.credits && <CreditNotice line={under.credits} />}
          {under.startsFrom !== undefined && (
            <AgentAside place="above">
              {agentCopy.startsFrom(under.startsFrom)}
            </AgentAside>
          )}
          {under.worksOn !== undefined && (
            <AgentAside place="above">
              {agentCopy.worksOn(under.worksOn)}
            </AgentAside>
          )}
          <SessionComposer {...under.composer} />
        </>
      );
    case "notice":
      return <StopNoticeBlock notice={under.notice} />;
    case "limit":
      return (
        <LimitRefusal
          composer={
            <SessionComposer
              value={under.message}
              retry
              sendFollowsText
              frame="box"
            />
          }
        />
      );
    case "runs":
      return (
        <>
          {under.signIn === true && (
            <StopNoticeBlock notice={{ kind: "sign-in" }} />
          )}
          <RunsLine starter={under.starter} />
        </>
      );
    case "none":
      return null;
  }
}
