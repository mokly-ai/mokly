import { StepList } from "@mokly/ui/step-list";
import "@mokly/ui/styles.css";

import { cloudCopy } from "../../../fixtures/cloud-machine";
import type { CloudFact, CloudState } from "../../../fixtures/cloud-machine";

import { Popover } from "./account-menu";
import { setupStepStates } from "./setup-step-states";

/** The facts under the state: each name, with its value at the row's end. */
function Facts({ facts }: { facts: readonly CloudFact[] }) {
  return (
    <dl className="fo-cloud-facts">
      {facts.map(({ label, value, code }) => (
        <div key={label} className="fo-cloud-fact">
          <dt>{label}</dt>
          <dd className={code === true ? "mono-value" : undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The status of the branch's cloud machine: its name and its state, then what
 * the stage shows and when it pauses while it runs, its setup steps while it
 * starts, and what the stage shows and how it starts again while it is
 * paused. It holds no action. The popover and More both draw it.
 */
export function CloudStatus({ state }: { state: CloudState }) {
  return (
    <div className="fo-cloud-status">
      <div className="fo-cloud-head">
        <span className="fo-cloud-title">{cloudCopy.title}</span>
        <span className="fo-cloud-state">
          <span className="fo-cloud-dot" data-cloud={state} />
          {cloudCopy.states[state]}
        </span>
      </div>
      {state === "starting" ? (
        <StepList {...setupStepStates} steps={cloudCopy.steps} />
      ) : (
        <Facts facts={cloudCopy[state]} />
      )}
      {state === "paused" && <p className="fo-cloud-note">{cloudCopy.wake}</p>}
    </div>
  );
}

/** The status in its popover, open under the full bar's cloud. */
export function CloudPopover({ state }: { state: CloudState }) {
  return (
    <Popover label={cloudCopy.title}>
      <CloudStatus state={state} />
    </Popover>
  );
}
