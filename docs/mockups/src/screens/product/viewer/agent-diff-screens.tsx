import type { Viewport } from "@mokly/mokly";
import { AgentNote } from "@mokly/ui/agent-log";

import { agentCopy } from "../../../fixtures/agent-copy";
import { footerFiles, footerTurn } from "../../../fixtures/agent-footer-turn";
import { imageFiles, imageTurn } from "../../../fixtures/agent-image-turn";
import { turn } from "../../../fixtures/agent-session";
import type { FinishedTurnFacts } from "../../../fixtures/agent-session";

import { BranchPanel, FinishedPanel, pushedHead } from "./agent-branch-panel";
import type { DiffAnswer } from "./agent-files";
import { AgentPage, pausedStage } from "./agent-page";
import type { AgentStage } from "./agent-page";
import { SessionLog } from "./agent-panel";
import { agentPath } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";
import { blankComposerAtRest } from "./agent-under";

/**
 * The drawings of a changed file's diff beside its open lines, each under
 * the pressed chip, as the open diff is: the read's wait, a binary file, a
 * diff of two hunks and a text file with no changed line; the runner's
 * three answers that show no lines; and the refusals of the read while the
 * turn's sandbox is paused or ended, and a read that failed. Each is one
 * screen component that renders in both viewports.
 */

/** The folder of the diff's drawings. */
const diffPath = agentPath + "/diff";

/** The live screens of Cal's branch, which hold the session's edit. */
const liveStage: AgentStage = { kind: "live", edited: true };

/**
 * Cal's first turn with the chip of `home.tsx` pressed, whose diff shows
 * `answer`, on the stage that the answer's sandbox gives. A diff of an ended
 * sandbox's turn stands above the log's line that the sandbox was lost.
 * While the read runs, the composer's Send waits disabled beside its blank
 * field.
 */
function FirstTurnDiff({
  viewport,
  screen,
  answer,
  stage = liveStage,
}: {
  viewport: Viewport;
  screen: string;
  answer: DiffAnswer;
  stage?: AgentStage;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={stage}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          open={{ file: turn.files[0].name, answer }}
          {...(answer === "lost"
            ? { after: <AgentNote>{agentCopy.lost}</AgentNote> }
            : {})}
          {...(answer === "reading" ? { under: blankComposerAtRest } : {})}
        />
      }
    />
  );
}

/**
 * A second turn of Cal's, after his first one, which pushed a second commit,
 * with the chip of `file` pressed, whose diff shows `answer`: the turn that
 * copied the brand kit's two hero images, or the turn that changed the
 * footer and the screen check.
 */
function LaterTurnDiff({
  viewport,
  screen,
  facts,
  file,
  answer,
}: {
  viewport: Viewport;
  screen: string;
  facts: FinishedTurnFacts;
  file: string;
  answer: DiffAnswer;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={liveStage}
      panel={
        <BranchPanel
          viewport={viewport}
          head={{ ...pushedHead(screen), commits: 2 }}
        >
          <SessionLog>
            <FinishedTurn />
            <FinishedTurn facts={facts} open={{ file, answer }} />
          </SessionLog>
        </BranchPanel>
      }
    />
  );
}

/** The read of `home.tsx`'s diff while it runs. */
export function AgentDiffReadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FirstTurnDiff
      viewport={viewport}
      screen={diffPath + "/reading"}
      answer="reading"
    />
  );
}

/** The diff of the first hero image, a binary file. */
export function AgentDiffBinaryScreen({ viewport }: { viewport: Viewport }) {
  return (
    <LaterTurnDiff
      viewport={viewport}
      screen={diffPath + "/binary"}
      facts={imageTurn}
      file={imageFiles[0].name}
      answer="binary"
    />
  );
}

/**
 * The diff of the footer, whose two edits are far apart: the second hunk
 * starts with its head.
 */
export function AgentDiffHunksScreen({ viewport }: { viewport: Viewport }) {
  return (
    <LaterTurnDiff
      viewport={viewport}
      screen={diffPath + "/hunks"}
      facts={footerTurn}
      file={footerFiles[0].name}
      answer="lines"
    />
  );
}

/** The diff of the screen check, whose change only made it runnable. */
export function AgentDiffNoLinesScreen({ viewport }: { viewport: Viewport }) {
  return (
    <LaterTurnDiff
      viewport={viewport}
      screen={diffPath + "/no-lines"}
      facts={footerTurn}
      file={footerFiles[1].name}
      answer="no-lines"
    />
  );
}

/** The runner found `home.tsx` no longer on the branch. */
export function AgentDiffNotFoundScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FirstTurnDiff
      viewport={viewport}
      screen={diffPath + "/not-found"}
      answer="not-found"
    />
  );
}

/** The runner could not read `home.tsx`. */
export function AgentDiffUnavailableScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <FirstTurnDiff
      viewport={viewport}
      screen={diffPath + "/not-found/unavailable"}
      answer="unavailable"
    />
  );
}

/** The diff of the larger hero image is larger than a read holds. */
export function AgentDiffTooLargeScreen({ viewport }: { viewport: Viewport }) {
  return (
    <LaterTurnDiff
      viewport={viewport}
      screen={diffPath + "/not-found/too-large"}
      facts={imageTurn}
      file={imageFiles[1].name}
      answer="too-large"
    />
  );
}

/** The turn's sandbox is paused: the pill says Paused. */
export function AgentDiffPausedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FirstTurnDiff
      viewport={viewport}
      screen={diffPath + "/paused"}
      answer="paused"
      stage={pausedStage}
    />
  );
}

/** The turn's sandbox was lost, as the log says under the turn. */
export function AgentDiffLostScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FirstTurnDiff
      viewport={viewport}
      screen={diffPath + "/paused/lost"}
      answer="lost"
      stage={pausedStage}
    />
  );
}

/** The turn's runner did not answer, so the read failed. */
export function AgentDiffFailedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <FirstTurnDiff
      viewport={viewport}
      screen={diffPath + "/paused/failed"}
      answer="failed"
    />
  );
}
