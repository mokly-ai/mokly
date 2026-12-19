import type { Viewport } from "@mokly/mokly";

import {
  alexMachine,
  calMachine,
  heightsTurn,
  priceTurn,
  pricingBranch,
} from "../../../fixtures/member-machine";
import { members } from "../../../fixtures/product";

import { RunsLine } from "./agent-notices";
import { SessionLog } from "./agent-panel";
import { SessionComposer } from "./agent-session-composer";
import { LiveTag } from "./agent-stage";
import { agentPath } from "./agent-tabs";
import type { TabReader } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";
import { CheckoutLine, MachineTabs } from "./machine-head";
import {
  liveSubject,
  MachinePage,
  MachinePanel,
  machinePlacePath,
  OptionCaption,
} from "./machine-parts";
import { otherLinks } from "./machine-place-screens";
import { machineRow, MachineSelector } from "./machine-selector";

/**
 * Option B: each machine has its own address and its own row in the branch
 * selector, with its label, its member, and its branch or Detached.
 */

const optionPath = machinePlacePath + "/option-b";
const detachedPath = optionPath + "/detached";

/** Cal on his own machine's address, where he sends the turns. */
export function OptionBScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <MachinePage
        viewport={viewport}
        screen={optionPath}
        subject={liveSubject(calMachine.label, "machine")}
        tag={<LiveTag />}
        panel={
          <MachinePanel
            viewport={viewport}
            head={
              <>
                <MachineTabs
                  tabs={[{ session: "heights", onMachine: true }]}
                  current={0}
                  screen={optionPath}
                />
                <CheckoutLine
                  machine={calMachine}
                  commits={pricingBranch.commits}
                />
              </>
            }
            foot={<SessionComposer />}
          >
            <SessionLog>
              <FinishedTurn facts={heightsTurn} />
            </SessionLog>
          </MachinePanel>
        }
      />
      <OptionCaption links={otherLinks(optionPath)}>
        B · The pill names the machine, not a branch. The line under the tab row
        names the checkout’s branch, which can change while connect runs. The
        branch’s own address keeps its sandbox and its sessions.
      </OptionCaption>
    </>
  );
}

/** Cal, who reads Alex's machine and sends nothing there. */
const reader: TabReader = {
  canStart: false,
  hidden: [],
  history: agentPath + "/history",
};

/** Cal reads Alex's machine, whose checkout is detached during a rebase. */
export function OptionBDetachedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <MachinePage
        viewport={viewport}
        screen={detachedPath}
        subject={liveSubject(alexMachine.label, "machine")}
        tag={<LiveTag />}
        panel={
          <MachinePanel
            viewport={viewport}
            head={
              <>
                <MachineTabs
                  tabs={[{ session: "price", onMachine: true }]}
                  current={0}
                  screen={detachedPath}
                  reader={reader}
                />
                <CheckoutLine machine={alexMachine} commits={0} />
              </>
            }
            foot={<RunsLine starter={members[1].name} />}
          >
            <SessionLog>
              <FinishedTurn who={members[1].name} facts={priceTurn} />
            </SessionLog>
          </MachinePanel>
        }
      />
      <OptionCaption links={otherLinks(detachedPath)}>
        B · A detached checkout connects. Cal reads Alex’s machine: no + in the
        tab row, and only Alex sends turns.
      </OptionCaption>
    </>
  );
}

/** The branch selector with the Machines group. */
export function OptionBSelectorScreen({ viewport }: { viewport: Viewport }) {
  const screen = optionPath + "/selector";
  return (
    <>
      <MachineSelector
        viewport={viewport}
        screen={screen}
        close={optionPath}
        pricing="Live"
        pricingTo={machinePlacePath}
        machines={[
          machineRow(calMachine, optionPath),
          machineRow(alexMachine, detachedPath),
        ]}
      />
      <OptionCaption links={otherLinks(screen)}>
        B · A Machines group above the branches, so that it stays in view. Each
        row shows the label, the member, and the branch or Detached.{" "}
        {pricingBranch.name} shows twice: as a branch and in the detail of
        cal-e2b-dev.
      </OptionCaption>
    </>
  );
}
