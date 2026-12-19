import type { Viewport } from "@mokly/mokly";

import {
  calMachine,
  heightsTurn,
  machineCopy,
  pricingBranch,
} from "../../../fixtures/member-machine";

import { SessionLog } from "./agent-panel";
import { SessionComposer } from "./agent-session-composer";
import { LiveTag } from "./agent-stage";
import { BranchLine } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";
import { MachineLine, MachineTabs } from "./machine-head";
import {
  liveSubject,
  MachinePage,
  MachinePanel,
  machinePlacePath,
  OptionCaption,
  SourceChoice,
  StageTags,
} from "./machine-parts";
import { otherLinks } from "./machine-place-screens";
import { MachineSelector } from "./machine-selector";

/**
 * Option A: the machine shows under the branch of its checkout, beside the
 * sessions of that branch's Mokly sandbox. The stage needs a choice between
 * the two sources of live screens.
 */

const optionPath = machinePlacePath + "/option-a";
const sandboxPath = optionPath + "/sandbox";

/**
 * The branch's address with Cal's session on his machine shown: Alex's
 * sandbox session and Cal's machine session share the row, and the stage
 * shows the screens of `source`.
 */
function OptionAPage({
  viewport,
  screen,
  source,
}: {
  viewport: Viewport;
  screen: string;
  source: "sandbox" | "machine";
}) {
  const choice = (
    <SourceChoice
      machine={calMachine.label}
      chosen={source}
      to={{ sandbox: sandboxPath, machine: optionPath }}
    />
  );
  // A phone's entry bar has no room for the choice beside its frame
  // picker, so the choice stands in the tab's head under the machine line.
  const phone = viewport === "mobile";
  return (
    <MachinePage
      viewport={viewport}
      screen={screen}
      subject={liveSubject(pricingBranch.name, "branch")}
      tag={
        phone ? (
          <LiveTag />
        ) : (
          <StageTags>
            <LiveTag />
            {choice}
          </StageTags>
        )
      }
      panel={
        <MachinePanel
          viewport={viewport}
          head={
            <>
              <MachineTabs
                tabs={[
                  { session: "copy", onMachine: false },
                  { session: "heights", onMachine: true },
                ]}
                current={1}
                screen={screen}
                marks
              />
              <BranchLine
                commits={pricingBranch.commits}
                pullRequest="offered"
                from={pricingBranch.from}
              />
              <MachineLine machine={calMachine} />
              {phone && <div className="fo-source-row">{choice}</div>}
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
  );
}

/** Cal's machine session shown, with the stage on his machine. */
export function OptionAScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <OptionAPage viewport={viewport} screen={optionPath} source="machine" />
      <OptionCaption links={otherLinks(optionPath)}>
        A · The machine joins the address of its checkout’s branch. Its sessions
        share the tab row with the sandbox’s, and the stage asks which source’s
        screens to show. A checkout with no branch is refused, and a branch
        switch moves the machine to another address.
      </OptionCaption>
    </>
  );
}

/** The same session shown while the stage shows the sandbox's screens. */
export function OptionASandboxScreen({ viewport }: { viewport: Viewport }) {
  return (
    <>
      <OptionAPage viewport={viewport} screen={sandboxPath} source="sandbox" />
      <OptionCaption links={otherLinks(sandboxPath)}>
        A · {machineCopy.source} set to {machineCopy.sandbox} while the shown
        session runs on {calMachine.label}: the stage and the log describe two
        different computers.
      </OptionCaption>
    </>
  );
}

/** The branch selector: one row for the branch and both its sources. */
export function OptionASelectorScreen({ viewport }: { viewport: Viewport }) {
  const screen = optionPath + "/selector";
  return (
    <>
      <MachineSelector
        viewport={viewport}
        screen={screen}
        close={optionPath}
        pricing={machineCopy.bothSources(calMachine.label)}
        pricingTo={optionPath}
      />
      <OptionCaption links={otherLinks(screen)}>
        A · The branch selector keeps one row for the branch. Its detail names
        both sources of live screens.
      </OptionCaption>
    </>
  );
}
