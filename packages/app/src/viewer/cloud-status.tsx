import type { ReactNode } from "react";

import { Action } from "../components/action";
import { AgentIcon } from "../components/agent-icons";
import { Icon } from "../components/icons";

import { stepWords } from "./build-copy";
import { Slot } from "./chrome";
import { cloudCopy } from "./cloud-copy";
import type { CloudMachine, CloudState } from "./cloud-machine";
import { MenuBody } from "./menu-list";
import { MenuPopover, popoverBody } from "./menu-popover";
import type { SetupStep } from "./setup-steps";

/** The glyph of each state of a setup step, as the stage's start card draws. */
const stepGlyphs = {
  done: <AgentIcon name="done" size={13} />,
  running: <AgentIcon name="running" size={14} />,
  waiting: <AgentIcon name="next" size={13} />,
} satisfies Record<SetupStep["state"], ReactNode>;

/** What the status shows: the machine, and whether a message starts it again. */
export interface CloudStatusInput {
  machine: CloudMachine;
  canWake: boolean;
}

/**
 * The cloud outline in the colour of the machine's state: muted while it is
 * paused and green while it runs. While it starts, a brighter copy of the
 * outline shows through a sheen that sweeps over the muted one, as the
 * skeleton's does. It is a picture, so assistive technology skips it.
 */
function CloudGlyph({ state }: { state: CloudState }) {
  return (
    <span className="fo-cloud-glyph" data-cloud={state} aria-hidden="true">
      <Icon name="cloud" />
      {state === "starting" && (
        <span className="fo-cloud-sheen">
          <Icon name="cloud" />
        </span>
      )}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fo-cloud-fact">
      <dt>{label}</dt>
      {children}
    </div>
  );
}

/** What the stage shows of a machine that does not start, and what is next. */
function Facts({
  machine,
}: {
  machine: Exclude<CloudMachine, { state: "starting" }>;
}) {
  const { showing, pauses, commit } = cloudCopy;
  const sha = machine.state === "paused" ? machine.sha : undefined;
  if (machine.state === "paused" && machine.showing === undefined) return null;
  return (
    <dl className="fo-cloud-facts">
      {machine.showing !== undefined && (
        <Fact label={showing.label}>
          <dd>{showing[machine.showing]}</dd>
        </Fact>
      )}
      {machine.state === "running" && (
        <Fact label={pauses.label}>
          <dd>{pauses.value}</dd>
        </Fact>
      )}
      {sha !== undefined && (
        <Fact label={commit}>
          <dd className="mono-value">{sha}</dd>
        </Fact>
      )}
    </dl>
  );
}

/**
 * The setup steps of a start, done up to the one that runs. The glyph is a
 * picture, so each step also says its state to assistive technology.
 */
function Steps({ steps }: { steps: readonly SetupStep[] }) {
  return (
    <ol className="fo-cloud-steps">
      {steps.map(({ label, state }) => (
        <li
          key={label}
          className="fo-cloud-step"
          data-step={state}
          aria-current={state === "running" ? "step" : undefined}
        >
          <span className="fo-cloud-step-glyph">{stepGlyphs[state]}</span>
          <span>
            {label}
            <span className="fo-sr-only">{", " + stepWords[state]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * The status of the cloud machine: its name and its state, then its setup
 * steps while it starts, or what the stage shows, when it pauses and how it
 * starts again. It holds no action. The popover and More both draw it.
 */
export function CloudStatus({ machine, canWake }: CloudStatusInput) {
  return (
    <div className="fo-cloud-status">
      <div className="fo-cloud-head">
        <span className="fo-cloud-title">{cloudCopy.title}</span>
        <span className="fo-cloud-state">
          <span className="fo-cloud-dot" data-cloud={machine.state} />
          {cloudCopy.states[machine.state]}
        </span>
      </div>
      {machine.state === "starting" ? (
        <Steps steps={machine.steps} />
      ) : (
        <Facts machine={machine} />
      )}
      {machine.state === "paused" && canWake && (
        <p className="fo-cloud-note">{cloudCopy.wake}</p>
      )}
    </div>
  );
}

/**
 * The full bar's cloud and the status that it opens. Its name and its tooltip
 * say the machine and its state, so the colour is never the only sign. The
 * status holds no row, so its body takes the focus as it opens; Escape and a
 * press outside close it and return focus to the cloud, unless another menu
 * of the bar opened in its place.
 */
export function CloudControl({
  status,
  open,
  another,
  onOpenChange,
}: {
  status: CloudStatusInput;
  open: boolean;
  /** Whether another menu of the bar is open in this one's place. */
  another: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state } = status.machine;
  const name = cloudCopy.title + ", " + cloudCopy.states[state];
  return (
    <Slot name="cloud" title={name} className="fo-top-fixed">
      <MenuPopover
        label={cloudCopy.title}
        open={open}
        another={another}
        onOpenChange={onOpenChange}
        trigger={(control) => (
          <span className="fo-cloud">
            <Action
              label={cloudCopy.title}
              accessibilityLabel={name}
              content={<CloudGlyph state={state} />}
              tone="quiet"
              size="sm"
              block
              singleLine
              expanded={open}
              hasPopup="dialog"
              onPress={() => onOpenChange(!open)}
              testID="viewer-cloud"
              buttonRef={control}
            />
          </span>
        )}
      >
        {({ placement, firstRef }) => (
          <MenuBody
            first=""
            firstRef={firstRef}
            named={cloudCopy.title}
            className="fo-canvas-menu-body"
            style={popoverBody(placement)}
          >
            <CloudStatus {...status} />
          </MenuBody>
        )}
      </MenuPopover>
    </Slot>
  );
}
