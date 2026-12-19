import type { Viewport } from "@mokly/mokly";
import { AgentAside } from "@mokly/ui/agent-notices";

import {
  calMachine,
  heightsTurn,
  machineCopy,
  pricingBranch,
} from "../../../fixtures/member-machine";
import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { SessionLog } from "./agent-panel";
import { SessionComposer } from "./agent-session-composer";
import { LiveTag } from "./agent-stage";
import { agentPath, BranchLine } from "./agent-tabs";
import type { TabReader } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";
import { MachineLine, MachineTabs } from "./machine-head";
import {
  liveSubject,
  MachinePage,
  MachinePanel,
  machinePlacePath,
  MachineTag,
  OptionCaption,
  StageTags,
} from "./machine-parts";
import { otherLinks } from "./machine-place-screens";
import { MachineSelector } from "./machine-selector";

/**
 * Option C: the machine replaces the Mokly sandbox of the agent branch. The
 * branch keeps its address, and only the machine's member adds a session.
 */

const optionPath = machinePlacePath + "/option-c";
const memberPath = optionPath + "/member";

/** Alex, who reads the branch and adds no session while Cal's machine runs it. */
const alexReader: TabReader = {
  canStart: false,
  hidden: [],
  history: agentPath + "/history",
};

/** The branch's address with the machine in place of its sandbox. */
function OptionCPage({
  viewport,
  screen,
  member,
}: {
  viewport: Viewport;
  screen: string;
  /** Whether Alex reads the branch, rather than Cal. */
  member: boolean;
}) {
  return (
    <MachinePage
      viewport={viewport}
      screen={screen}
      subject={liveSubject(pricingBranch.name, "branch")}
      {...(member ? { account: namedReader(members[1]) } : {})}
      tag={
        // A phone's entry bar has no room for the machine's tag beside its
        // frame picker; the machine line in the tab's head names it there.
        viewport === "mobile" ? (
          <LiveTag />
        ) : (
          <StageTags>
            <LiveTag />
            <MachineTag label={calMachine.label} />
          </StageTags>
        )
      }
      panel={
        <MachinePanel
          viewport={viewport}
          head={
            <>
              <MachineTabs
                tabs={[{ session: "heights", onMachine: true }]}
                current={0}
                screen={screen}
                {...(member ? { reader: alexReader } : {})}
              />
              <BranchLine
                commits={pricingBranch.commits}
                pullRequest={member ? "none" : "offered"}
                from={pricingBranch.from}
              />
              <MachineLine machine={calMachine} />
            </>
          }
          foot={
            member ? (
              <AgentAside>
                {machineCopy.runsBranch(members[0].name, calMachine.label)}
              </AgentAside>
            ) : (
              <SessionComposer />
            )
          }
        >
          <SessionLog>
            <FinishedTurn
              facts={heightsTurn}
              {...(member ? { who: members[0].name } : {})}
            />
          </SessionLog>
        </MachinePanel>
      }
    />
  );
}

/** Cal on the branch that his machine runs. */
export function OptionCScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <OptionCPage viewport={viewport} screen={optionPath} member={false} />
      <OptionCaption links={otherLinks(optionPath)}>
        C · The branch keeps its address and its pill. The stage and the head
        name the machine in place of the Mokly sandbox. A checkout with no
        branch is refused.
      </OptionCaption>
    </>
  );
}

/** Alex reads the branch: no + and no composer. */
export function OptionCMemberScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <OptionCPage viewport={viewport} screen={memberPath} member />
      <OptionCaption links={otherLinks(memberPath)}>
        C · Alex reads the branch. Today every member can add a session to an
        agent branch. Here the + and the composer go away while Cal’s machine
        runs the branch.
      </OptionCaption>
    </>
  );
}

/** The branch selector: the branch's row names the machine. */
export function OptionCSelectorScreen({ viewport }: { viewport: Viewport }) {
  const screen = optionPath + "/selector";
  return (
    <>
      <MachineSelector
        viewport={viewport}
        screen={screen}
        close={optionPath}
        pricing={machineCopy.liveOn(calMachine.label)}
        pricingTo={optionPath}
      />
      <OptionCaption links={otherLinks(screen)}>
        C · The branch keeps its one row, which names the machine that serves
        it.
      </OptionCaption>
    </>
  );
}
