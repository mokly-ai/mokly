import { cloudCopy } from "../../../fixtures/cloud-machine";
import type { CloudState } from "../../../fixtures/cloud-machine";
import { Icon } from "../icons";
import { Action } from "../page-parts";

/** The drawing of the open status, which the cloud and More open. */
export const cloudMachinePath = "app/viewer/menus/cloud-machine";

/** The drawing of the status of one state of the machine. */
export function cloudStatusPath(state: CloudState): string {
  return state === "running"
    ? cloudMachinePath
    : cloudMachinePath + "/" + state;
}

/** The cloud in the bar: what the machine does, and whether its status shows. */
export interface BarCloud {
  state: CloudState;
  open?: boolean;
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
      <Icon name="cloud" size={17} />
      {state === "starting" && (
        <span className="fo-cloud-sheen">
          <Icon name="cloud" size={17} />
        </span>
      )}
    </span>
  );
}

/**
 * The full bar's cloud control: the quiet registered Button with the glyph as
 * its content. Its name and its tooltip say the machine and its state, so the colour is never the only
 * sign. It opens the machine's status.
 */
export function CloudTrigger({
  cloud,
  to,
}: {
  cloud: BarCloud;
  /** The catalogue entry the cloud opens. A published slot opens none. */
  to?: string;
}) {
  const name = cloudCopy.title + ", " + cloudCopy.states[cloud.state];
  return (
    <span
      className={"fo-cloud" + (cloud.open === true ? " fo-cloud-open" : "")}
      title={name}
    >
      <Action
        instance="viewer-cloud"
        label={cloudCopy.title}
        whole={name}
        tone="quiet"
        size="sm"
        block
        singleLine
        expanded={cloud.open === true}
        to={to}
        content={<CloudGlyph state={cloud.state} />}
      />
    </span>
  );
}
