import { useCallback } from "react";
import type { Ref } from "react";
import type { TextInput } from "react-native";

import { AgentRefusal } from "@mokly/ui/agent-notices";

import { canRetry, formError } from "../../api/form-error";
import { writeFailure } from "../../components/write-failure";
import type { AgentFollowWrite } from "../../data/agent-follow-state";
import { stopAgentSessionTurn } from "../../data/agent-sessions";
import { useAgentMessagesPaused } from "../../data/configuration-provider";
import type { SettingsSection } from "../../settings/routes";
import {
  alwaysSendable,
  nothingToDo,
  useWrite,
  writeLabel,
} from "../../settings/write";

import { Composer } from "./composer";
import { composerCopy, noticeCopy } from "./copy";
import { creditLine } from "./credit-line";
import { endedRetry } from "./kept-retries";
import {
  CreditLine,
  LimitRows,
  NoLoginNotice,
  PausedLine,
  RunsLine,
  SignInNotice,
  SkippedLoginLine,
  SpentNotice,
} from "./notices";
import { sendRefusal } from "./refusals";
import type { SkippedLogin } from "./skipped-login";
import { composerLines, placeKey } from "./state";
import type { AgentFoot, FootPlace } from "./state";
import type { AgentTabState } from "./use-agent-tab";
import { writeWith } from "./use-draft-files";

/** The panes that the notices under the log open, and the spent notice's read. */
export interface FootExits {
  openBilling: (section?: SettingsSection) => void;
  openAgents: () => void;
  /** Read the project again while the spent notice shows. */
  recheckSpent: () => void;
}

/**
 * The reader's own composer, in its refusal frame: the lines over it, the
 * rows of a refusal
 * at the workspace's limit, and the send's cause above the composer's box
 * with Details beneath it.
 */
function OwnComposer({
  projectId,
  place,
  foot,
  tab,
  apply,
  skipped,
  onReplace,
  field,
}: {
  projectId: string;
  place: FootPlace;
  foot: Extract<AgentFoot, { kind: "composer" }>;
  tab: AgentTabState;
  apply: (write: AgentFollowWrite) => void;
  skipped: SkippedLogin | undefined;
  /** Open the reader's Agents pane, where they replace their own login. */
  onReplace: () => void;
  field: Ref<TextInput> | undefined;
}) {
  const paused = useAgentMessagesPaused();
  const stop = useWrite(nothingToDo, alwaysSendable);
  const session = place.kind === "session" ? place.session : undefined;
  const sessionId = session?.id;
  const files = tab.files(place);
  const { stopRetry } = tab;
  const onStop = useCallback(() => {
    if (sessionId === undefined) return;
    // A message that waits for its files, and the messages of a Try again that
    // did not go yet, must not start work after a Stop.
    files.stop();
    stopRetry(sessionId);
    void stop.run(async () => {
      await stopAgentSessionTurn(projectId, sessionId);
      apply({ kind: "stop", sessionId });
    });
  }, [stop, projectId, sessionId, apply, files, stopRetry]);
  const send = writeWith(tab.send, files);
  const error = tab.refusals[placeKey(place)];
  // A refusal that the tab answers in its own way stands as its notice, or
  // as the limit's refusal; every other failure is the composer's own.
  const own = error && !sendRefusal(error) ? error : undefined;
  const shown = foot.limit ? foot.limit.error : own;
  const cause = foot.limit
    ? noticeCopy.limit.cause
    : own && formError(own, {}).message;
  const retryable =
    shown !== undefined &&
    (foot.limit !== undefined || canRetry(shown)) &&
    !endedRetry(shown);
  // A retry of a failed turn that a refusal stopped goes on here, also once
  // the notice or the pause that stopped it is over: Try again sends the
  // refused message and those after it, not the field's text.
  const again = session && tab.rest(session);
  const label = writeLabel(
    { pending: send.pending, error: shown, answered: !retryable },
    again ? composerCopy.retry : composerCopy.send,
    composerCopy.sending,
    composerCopy.retry,
  );
  // Only the starter's own session gives credit facts, and a draft has none.
  const credit = session?.credits ? creditLine(session.credits) : undefined;
  const lines = composerLines({
    paused: paused ? <PausedLine key="paused" /> : undefined,
    skipped: skipped && (
      <SkippedLoginLine key="skipped" scope={skipped} onReplace={onReplace} />
    ),
    credit: credit && <CreditLine key="credit" line={credit} />,
  });
  return (
    <>
      {lines}
      <AgentRefusal
        rows={foot.limit && <LimitRows branches={foot.limit.branches} />}
      >
        <div className="fo-agent-send-failure">
          {writeFailure(
            cause,
            shown,
            <Composer
              frame="box"
              value={tab.text(place)}
              onChange={(next) => tab.setText(place, next)}
              running={session?.activity === "running"}
              send={{
                write: send,
                label,
                onSend: () =>
                  session && again
                    ? tab.sendAgain(session, again)
                    : tab.sendFrom(place),
                // Nothing goes while agent messages are paused.
                held: paused,
                repeats: again !== undefined,
              }}
              stop={{ write: stop, onStop }}
              choice={tab.model}
              onChoose={tab.setModel}
              field={field}
              context={tab.context}
              files={files}
            />,
          )}
        </div>
      </AgentRefusal>
    </>
  );
}

/** What stands under the log, by the foot that the tab's rules give. */
export function Foot({
  projectId,
  place,
  foot,
  tab,
  apply,
  exits,
  skipped,
  field,
}: {
  projectId: string;
  place: FootPlace;
  foot: AgentFoot;
  tab: AgentTabState;
  apply: (write: AgentFollowWrite) => void;
  exits: FootExits;
  /** The line of a skipped login over the reader's composer, if any. */
  skipped?: SkippedLogin;
  /** The composer's message field's handle, where the foot is a composer. */
  field?: Ref<TextInput>;
}) {
  switch (foot.kind) {
    case "none":
      return null;
    case "runs":
      return (
        <>
          {foot.signIn && <SignInNotice />}
          <RunsLine starter={foot.starter} />
        </>
      );
    case "sign-in":
      return <SignInNotice />;
    case "spent":
      return (
        <SpentNotice
          spent={foot.spent}
          owner={foot.owner}
          onOpenBilling={() => exits.openBilling("pool")}
          onRecheck={exits.recheckSpent}
        />
      );
    case "no-login":
      return (
        <NoLoginNotice
          data={foot.data}
          owner={foot.owner}
          onConnect={exits.openAgents}
          onOpenBilling={() => exits.openBilling("pool")}
        />
      );
    case "composer":
      return (
        <OwnComposer
          projectId={projectId}
          place={place}
          foot={foot}
          tab={tab}
          apply={apply}
          skipped={skipped}
          onReplace={exits.openAgents}
          field={field}
        />
      );
  }
}
