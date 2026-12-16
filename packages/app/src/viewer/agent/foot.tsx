import { useCallback } from "react";
import type { Ref } from "react";
import type { TextInput } from "react-native";

import { AgentAside, AgentRefusal } from "@mokly/ui/agent-notices";

import { formError, nonRetryable } from "../../api/form-error";
import { writeFailure } from "../../components/write-failure";
import type { AgentFollowWrite } from "../../data/agent-follow-state";
import { stopAgentSessionTurn } from "../../data/agent-sessions";
import type { SessionAgent } from "../../data/agent-sessions";
import type { SettingsSection } from "../../settings/routes";
import {
  alwaysSendable,
  nothingToDo,
  useWrite,
  writeLabel,
} from "../../settings/write";

import { Composer } from "./composer";
import { agentCopy, composerCopy, noticeCopy } from "./copy";
import { creditLine } from "./credit-line";
import {
  CreditLine,
  LimitRows,
  NoLoginNotice,
  RunsLine,
  SignInNotice,
  SkippedLoginLine,
  SpentNotice,
} from "./notices";
import type { SkippedLogin } from "./skipped-login";
import { composerLines, placeKey } from "./state";
import type { AgentFoot, FootPlace } from "./state";
import type { AgentTabState } from "./use-agent-tab";

/** The panes that the notices under the log open, and the spent notice's read. */
export interface FootExits {
  openBilling: (section?: SettingsSection) => void;
  openAgents: () => void;
  /** Read the project again while the spent notice shows. */
  recheckSpent: () => void;
}

/**
 * The reader's own composer, in its refusal frame: the lines over it, the
 * line of a draft on a branch that Mokly did not make, the rows of a refusal
 * at the workspace's limit, and the send's cause above the composer's box
 * with Details beneath it.
 */
function OwnComposer({
  agent,
  projectId,
  place,
  foot,
  tab,
  apply,
  skipped,
  onReplace,
  field,
}: {
  agent: SessionAgent;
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
  const stop = useWrite(nothingToDo, alwaysSendable);
  const session = place.kind === "session" ? place.session : undefined;
  const sessionId = session?.id;
  const onStop = useCallback(() => {
    if (sessionId === undefined) return;
    void stop.run(async () => {
      await stopAgentSessionTurn(projectId, sessionId);
      apply({ kind: "stop", sessionId });
    });
  }, [stop, projectId, sessionId, apply]);
  const send = tab.send;
  const error = tab.sentKey === placeKey(place) ? send.error : undefined;
  // A refusal that the tab answers in its own way stands as its notice, or
  // as the limit's refusal; every other failure is the composer's own.
  const own = error && !tab.refusal ? error : undefined;
  const shown = foot.limit ? foot.limit.error : own;
  const cause = foot.limit
    ? noticeCopy.limit.cause
    : own && formError(own, {}).message;
  const retryable =
    foot.limit !== undefined ||
    (own !== undefined &&
      own.reason !== "unrecognized" &&
      !nonRetryable.has(own.reason));
  const label = writeLabel(
    { pending: send.pending, error: shown, answered: !retryable },
    composerCopy.send,
    composerCopy.sending,
    composerCopy.retry,
  );
  // A refused send of a failed turn's messages stands here too, and Try
  // again sends the refused message and those after it, not the field's text.
  const again =
    session && shown !== undefined && retryable ? tab.again : undefined;
  // Only the starter's own session gives credit facts, and a draft has none.
  const credit = session?.credits ? creditLine(session.credits) : undefined;
  const lines = composerLines({
    skipped: skipped && (
      <SkippedLoginLine
        key="skipped"
        agent={agent}
        scope={skipped}
        onReplace={onReplace}
      />
    ),
    credit: credit && <CreditLine key="credit" line={credit} />,
  });
  return (
    <>
      {lines}
      {foot.startsFrom !== undefined && (
        <AgentAside place="above">
          {agentCopy.startsFrom(foot.startsFrom)}
        </AgentAside>
      )}
      <AgentRefusal
        rows={foot.limit && <LimitRows branches={foot.limit.branches} />}
      >
        <div className="fo-agent-send-failure">
          {writeFailure(
            cause,
            shown,
            <Composer
              agent={agent}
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
                // A draft that no start branch is known for sends nothing.
                held: place.kind === "branch-draft" && place.branch === "",
                repeats: again !== undefined,
              }}
              stop={{ write: stop, onStop }}
              menu={{
                source: tab.models,
                choice: tab.choiceOf(place),
                sessionAgent: session?.agent,
                onPick: (choice, newSession) =>
                  tab.pick(place, choice, newSession),
              }}
              field={field}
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
  const agent = tab.agentOf(place);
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
          agent={agent}
          data={foot.data}
          owner={foot.owner}
          onConnect={exits.openAgents}
          onOpenBilling={() => exits.openBilling("pool")}
        />
      );
    case "composer":
      return (
        <OwnComposer
          agent={agent}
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
