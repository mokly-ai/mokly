import type { Viewport } from "@mokly/mokly";
import { AgentPrompt } from "@mokly/ui/agent-log";
import { AgentAside } from "@mokly/ui/agent-notices";
import { AgentStartSteps } from "@mokly/ui/agent-start-steps";

import {
  localCopy,
  newWorktree,
  setupOutput,
  shownCheckout,
  unpushedCommits,
} from "../../../fixtures/local-mode";
import { AgentGlyph } from "../agent-icons";
import { Action } from "../page-parts";

import { stepGlyphs, TurnFailure } from "./agent-log";
import { SessionLog } from "./agent-panel";
import { SessionComposer } from "./agent-session-composer";
import {
  LocalAgentPanel,
  LocalTabs,
  localStartPath,
} from "./local-agent-panel";
import type { LocalSessionTab } from "./local-agent-panel";
import { draftTabs, LocalDraftState } from "./local-agent-screens";
import { StartPlacePicker } from "./local-start-picker";
import type { CloudAccess, StartPlace } from "./local-start-picker";
import { LocalViewerPage } from "./local-viewer";

// status: "ahead" (local mode, agent sessions, Claude)

/**
 * A new session's draft with the start place picker, and the session of a
 * new worktree while the app prepares it and after its setup failed.
 */

const copy = localCopy.start;

/** What a draft says Claude works on, by the chosen place. */
function draftDetail(place: StartPlace): string {
  switch (place) {
    case "local":
      return copy.draft.local(shownCheckout.branch);
    case "worktree":
      return copy.draft.worktree(newWorktree.from);
    case "cloud":
      return copy.draft.cloud(shownCheckout.branch);
  }
}

/**
 * The draft tab with the chosen place: its empty session, then the note of
 * unpushed commits when Cloud is chosen and the checkout has some, the
 * composer, and the picker under it, open or not.
 */
function StartPage({
  viewport,
  name,
  place,
  open = false,
  cloud = "available",
  unpushed = false,
}: {
  viewport: Viewport;
  name?: string;
  place: StartPlace;
  open?: boolean;
  cloud?: CloudAccess;
  unpushed?: boolean;
}) {
  const screen =
    name === undefined ? localStartPath : localStartPath + "/" + name;
  return (
    <LocalViewerPage
      viewport={viewport}
      screen={screen}
      signIn={cloud === "signed-out" ? "signed-out" : "signed-in"}
      agent={{
        panel: (
          <LocalAgentPanel
            viewport={viewport}
            head={<LocalTabs tabs={draftTabs} current={2} screen={screen} />}
            foot={
              <>
                {unpushed && (
                  <AgentAside place="above">
                    {copy.unpushed(unpushedCommits)}
                  </AgentAside>
                )}
                <SessionComposer />
                <StartPlacePicker
                  chosen={place}
                  open={open}
                  cloud={cloud}
                  {...(open ? {} : { to: localStartPath })}
                />
              </>
            }
          >
            <LocalDraftState detail={draftDetail(place)} />
          </LocalAgentPanel>
        ),
      }}
    />
  );
}

/** The picker open on Local checkout, with all three places. */
export function StartScreen({ viewport }: { viewport: Viewport }) {
  return <StartPage viewport={viewport} place="local" open />;
}

/** New worktree chosen, with its start branch. */
export function StartWorktreeChosenScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <StartPage viewport={viewport} name="new-worktree" place="worktree" />;
}

/** Signed out: Cloud is disabled, and the picker fell back to Local checkout. */
export function StartSignedOutScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StartPage
      viewport={viewport}
      name="cloud-signed-out"
      place="local"
      open
      cloud="signed-out"
    />
  );
}

/** Signed in, but the checkout matches no project: Cloud is disabled. */
export function StartNoProjectScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StartPage
      viewport={viewport}
      name="cloud-no-project"
      place="local"
      open
      cloud="no-project"
    />
  );
}

/** Cloud chosen while the checkout has commits that are not pushed. */
export function StartUnpushedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StartPage viewport={viewport} name="unpushed" place="cloud" unpushed />
  );
}

/** The new worktree's drawings. */
const worktreePath = localStartPath + "/worktree";

/** The new worktree's session, which its first message titles. */
const worktreeTabs = (running: boolean): readonly LocalSessionTab[] => [
  { id: "hero-copy", title: newWorktree.prompt, running, to: worktreePath },
];

/** The current checkout's screens, dimmed under the note that names them. */
function PreviousScreens({ note }: { note: string }) {
  return (
    <div className="fo-agent-stage-cover">
      <p className="fo-agent-stage-note" role="status">
        <AgentGlyph name="running" size={14} />
        {note}
      </p>
    </div>
  );
}

/**
 * The window on the new worktree after Send: the pill names its branch, the
 * stage keeps the screens of the checkout that the session started from
 * under their note, and the tab shows the first message with the setup's
 * steps, or the failed setup with its output and Try again.
 */
function WorktreePage({
  viewport,
  failed,
}: {
  viewport: Viewport;
  failed: boolean;
}) {
  const screen = failed ? worktreePath + "/failed" : worktreePath;
  return (
    <LocalViewerPage
      viewport={viewport}
      screen={screen}
      branch={newWorktree.branch}
      shows={failed ? "failed" : "starting"}
      agent={{
        cover: <PreviousScreens note={copy.stageNote(shownCheckout.branch)} />,
        panel: (
          <LocalAgentPanel
            viewport={viewport}
            head={
              <LocalTabs
                tabs={worktreeTabs(!failed)}
                current={0}
                screen={screen}
              />
            }
            foot={<SessionComposer sendFollowsText={!failed} />}
          >
            <SessionLog>
              <AgentPrompt who="You">{newWorktree.prompt}</AgentPrompt>
              {failed ? (
                <TurnFailure
                  title={copy.failed}
                  error={setupOutput}
                  action={
                    <Action
                      instance="local-setup-retry"
                      label={localCopy.host.retry}
                      tone="secondary"
                      size="sm"
                      icon="retry"
                    />
                  }
                />
              ) : (
                <AgentStartSteps
                  title={copy.preparing}
                  glyphs={stepGlyphs}
                  steps={copy.steps.map((label, index) => ({
                    label,
                    state:
                      index < 1 ? "done" : index === 1 ? "running" : "waiting",
                  }))}
                />
              )}
            </SessionLog>
          </LocalAgentPanel>
        ),
      }}
    />
  );
}

/** The app prepares the new worktree. */
export function WorktreePreparingScreen({ viewport }: { viewport: Viewport }) {
  return <WorktreePage viewport={viewport} failed={false} />;
}

/** The new worktree's setup failed; the worktree stays. */
export function WorktreeFailedScreen({ viewport }: { viewport: Viewport }) {
  return <WorktreePage viewport={viewport} failed />;
}
