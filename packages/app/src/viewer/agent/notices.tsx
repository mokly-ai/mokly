import { useEffect } from "react";

import { AgentAside, AgentLine, AgentNotice } from "@mokly/ui/agent-notices";
import type { AgentNoticeFrame } from "@mokly/ui/agent-notices";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ContentList } from "../../components/controls";
import { Icon } from "../../components/icons";
import type { AgentBranch } from "../../data/agent-branches";
import type { AgentSession } from "../../data/agent-sessions";
import { useConfigurationRefreshNow } from "../../data/configuration-provider";

import { agentCopy, noticeCopy } from "./copy";
import type { CreditWords } from "./credit-line";
import { noLoginWords } from "./no-login";
import type { LoginRequired } from "./no-login";
import { useGitHubSignIn } from "./sign-in";
import { spentWords } from "./spent";
import { useSpentRecheck } from "./spent-recheck";
import type { Spent } from "./state";

/**
 * The notices and lines under the log of the Agent tab. A notice says what
 * stops the reader's next message, in the composer's place or over the line
 * of another member's session; a line stands over the composer.
 */

/**
 * The sign-in notice of a member whose GitHub token Mokly cannot use, with
 * its one way on, Sign in with GitHub. `frame` is `plain` in a dialog's body,
 * such as the New branch dialog's.
 */
export function SignInNotice({ frame }: { frame?: AgentNoticeFrame }) {
  const signIn = useGitHubSignIn();
  const { write } = signIn;
  return (
    <AgentNotice
      frame={frame}
      title={noticeCopy.signIn.title}
      actions={write.around(
        <Action
          label={write.label(noticeCopy.signIn.action, noticeCopy.signingIn)}
          tone="primary"
          size="sm"
          icon="github"
          write={write}
          operation={noticeCopy.signingInHeard}
          onPress={signIn.start}
          testID="agent-sign-in"
        />,
      )}
    />
  );
}

/**
 * The notice of a workspace that gets no new sandbox time: when sessions
 * resume and the minutes that the workspace used. An owner gets the way on,
 * to Billing at the agent pool, and everyone else reads the sentence that
 * asks an owner. While it shows, the project is read again on focus, when
 * the tab shows again and once a minute, so the composer comes back once
 * sandbox time does.
 */
export function SpentNotice({
  spent,
  owner,
  onOpenBilling,
  onRecheck,
  frame,
}: {
  spent: Spent;
  owner: boolean;
  onOpenBilling: () => void;
  /** Read the project again, which removes the notice once time is back. */
  onRecheck: () => void;
  /** `plain` in a dialog's body, such as the New branch dialog's. */
  frame?: AgentNoticeFrame;
}) {
  useSpentRecheck(onRecheck);
  const words = spentWords(spent, owner);
  return (
    <AgentNotice
      frame={frame}
      title={words.title}
      detail={words.detail}
      actions={
        words.action && (
          <Action
            label={words.action}
            tone="primary"
            size="sm"
            onPress={onOpenBilling}
            testID="agent-spent-billing"
          />
        )
      }
    />
  );
}

/**
 * The notice that takes the composer's place when no login can run the next
 * turn, with the way to connect one. Its line says what the refusal's facts
 * say is spent, and an owner of a Team workspace at its overage limit also
 * gets Open billing, which opens Billing at the agent pool.
 */
export function NoLoginNotice({
  data,
  owner,
  onConnect,
  onOpenBilling,
  frame,
}: {
  data: LoginRequired | undefined;
  owner: boolean;
  onConnect: () => void;
  onOpenBilling: () => void;
  /** `plain` in a dialog's body, such as the New branch dialog's. */
  frame?: AgentNoticeFrame;
}) {
  const words = noLoginWords(data, owner);
  return (
    <AgentNotice
      frame={frame}
      title={noticeCopy.noLogin.title}
      detail={words.detail}
      actions={
        <>
          <Action
            label={noticeCopy.noLogin.action}
            tone="primary"
            size="sm"
            onPress={onConnect}
            testID="agent-connect"
          />
          {words.openBilling && (
            <Action
              label={noticeCopy.spent.openBilling}
              tone="secondary"
              size="sm"
              onPress={onOpenBilling}
            />
          )}
        </>
      }
    />
  );
}

/**
 * The line in the composer's place of a reader who does not run the shown
 * session, because only its starter sends its messages.
 */
export function RunsLine({ starter }: { starter: string }) {
  return <AgentAside>{agentCopy.runs(starter)}</AgentAside>;
}

/**
 * The line over the reader's composer, in a session or a draft, while the
 * next turn skips a refused login: the reader's own, with Replace, which
 * opens the reader's Agents pane, or the workspace's, with no Replace.
 */
export function SkippedLoginLine({
  scope,
  onReplace,
}: {
  scope: "personal" | "workspace";
  onReplace: () => void;
}) {
  return (
    <AgentLine
      glyph={<Icon name="problem" size={14} />}
      tone="warning"
      action={
        scope === "personal" && (
          <Action
            label={noticeCopy.skipped.action}
            tone="quiet"
            size="sm"
            onPress={onReplace}
          />
        )
      }
    >
      {noticeCopy.skipped[scope]}
    </AgentLine>
  );
}

/**
 * The line over the reader's composer while the operator pauses agent
 * messages, with no action. A turn that runs still finishes. After a send
 * that the API refused as paused before the page's configuration answer said
 * so, the line reads the answer again, which then holds Send.
 */
export function PausedLine({ held }: { held: boolean }) {
  const refresh = useConfigurationRefreshNow();
  useEffect(() => {
    if (!held) refresh();
  }, [held, refresh]);
  return (
    <AgentLine glyph={<Icon name="problem" size={14} />} tone="warning">
      {noticeCopy.paused}
    </AgentLine>
  );
}

/**
 * The credit line over the starter's composer while the session's newest
 * turn ran on Mokly credits, nearest the composer, with the warning ink on
 * its glyph where its words say so.
 */
export function CreditLine({ line }: { line: CreditWords }) {
  return (
    <AgentLine
      glyph={<AgentIcon name="credits" size={14} />}
      tone={line.warning ? "warning" : undefined}
    >
      {line.words}
    </AgentLine>
  );
}

/**
 * The rows of the branches that run turns at the workspace's limit: each
 * branch with its start branch and the session whose turn runs.
 */
export function LimitRows({
  branches,
}: {
  branches: readonly { branch: AgentBranch; session: AgentSession }[];
}) {
  const copy = noticeCopy.limit;
  return (
    <ContentList
      label={copy.rows}
      rows={branches.map(({ branch, session }) => ({
        id: branch.id,
        title: branch.name,
        detail:
          copy.from(branch.startBranch) +
          " · " +
          (session.title ?? agentCopy.untitled),
        meta: agentCopy.working,
        status: "warning",
      }))}
    />
  );
}
