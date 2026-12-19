import type { Viewport } from "@mokly/mokly";

import { copyTurn, pricingBranch } from "../../../fixtures/member-machine";
import { members } from "../../../fixtures/product";

import { RunsLine } from "./agent-notices";
import { SessionLog } from "./agent-panel";
import { LiveTag } from "./agent-stage";
import { BranchLine } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";
import { MachineTabs } from "./machine-head";
import {
  liveSubject,
  MachinePage,
  MachinePanel,
  machinePlacePath,
  OptionCaption,
} from "./machine-parts";

/**
 * The parent drawing of the machine-place review: the agent branch
 * `feature/pricing-cards` before Cal connects his machine, with its Mokly
 * sandbox and Alex's session in it. Each option of the review adds Cal's
 * machine `cal-e2b-dev`, whose checkout is on this branch.
 */

/** The drawings of the review, which each note links. */
export const reviewLinks = [
  { to: machinePlacePath, label: "Before connect" },
  { to: machinePlacePath + "/option-a", label: "A · Under its branch" },
  { to: machinePlacePath + "/option-b", label: "B · Its own row" },
  { to: machinePlacePath + "/option-c", label: "C · In place of the sandbox" },
] as const;

/** The review's links but the one to the drawing itself. */
export function otherLinks(screen: string) {
  return reviewLinks.filter(
    (link) => !screen.startsWith(link.to + "/") && link.to !== screen,
  );
}

export function MachinePlaceScreen({ viewport }: { viewport: Viewport }) {
  const screen = machinePlacePath;
  return (
    <>
      <MachinePage
        viewport={viewport}
        screen={screen}
        subject={liveSubject(pricingBranch.name, "branch")}
        tag={<LiveTag />}
        panel={
          <MachinePanel
            viewport={viewport}
            head={
              <>
                <MachineTabs
                  tabs={[{ session: "copy", onMachine: false }]}
                  current={0}
                  screen={screen}
                />
                <BranchLine
                  commits={pricingBranch.commits}
                  pullRequest="offered"
                  from={pricingBranch.from}
                />
              </>
            }
            foot={<RunsLine starter={members[1].name} />}
          >
            <SessionLog>
              <FinishedTurn who={members[1].name} facts={copyTurn} />
            </SessionLog>
          </MachinePanel>
        }
      />
      <OptionCaption links={otherLinks(screen)}>
        Today: the agent branch {pricingBranch.name} with its Mokly sandbox,
        where Alex runs a session. Cal now runs mokly connect on cal-e2b-dev,
        whose checkout is on this branch. Each option shows where the viewer
        puts that machine.
      </OptionCaption>
    </>
  );
}
