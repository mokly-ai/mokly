import { cloudCopy } from "../../../fixtures/cloud-machine";
import type { CloudFact, CloudState } from "../../../fixtures/cloud-machine";
import { AgentGlyph } from "../agent-icons";

import { Popover } from "./account-menu";

/** The glyph of each state of a setup step, as the stage's start card draws. */
const stepGlyphs = {
  done: <AgentGlyph name="done" size={13} />,
  running: <AgentGlyph name="running" size={14} />,
  waiting: <AgentGlyph name="next" size={13} />,
};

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
 * The setup steps of a start, done up to the one that runs. The glyph is a
 * picture, so each step also says its state to assistive technology.
 */
function Steps() {
  return (
    <ol className="fo-cloud-steps">
      {cloudCopy.steps.map(({ label, state }) => (
        <li
          key={label}
          className="fo-cloud-step"
          data-step={state}
          aria-current={state === "running" ? "step" : undefined}
        >
          <span className="fo-cloud-step-glyph">{stepGlyphs[state]}</span>
          <span>
            {label}
            <span className="fo-sr-only">
              {", " + cloudCopy.stepStates[state]}
            </span>
          </span>
        </li>
      ))}
    </ol>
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
      {state === "starting" ? <Steps /> : <Facts facts={cloudCopy[state]} />}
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
