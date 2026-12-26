import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";
import { EditStatus } from "@mokly/ui/edit-status";

import { CatalogueLinks } from "../../../components/catalogue-links";
import type { CloudState } from "../../../fixtures/cloud-machine";
import { sample } from "../../../fixtures/product";
import { heroEditChange, propEditCopy } from "../../../fixtures/prop-edit";
import { publication } from "../../../fixtures/publications";

import type { PropsForm } from "./props-edit-panel";
import { PropsInspect } from "./props-edit-panel";
import { ViewerScreen } from "./screen";

const screen = "app/viewer/branch/props";

/**
 * A prop edit on the stored screens of the branch: Cal selected the hero of
 * Home on the canvas and changed its tone on the Props tab of Inspect. The
 * stored screens stay in view, clear and undimmed, until the live screens of
 * the same commit are ready, and the bar's cloud names the machine that
 * starts for them. The panel and the selection stay when the screens change.
 */
function PropsPage({
  viewport,
  variant,
  form,
  cloud,
  edited = false,
  updating = false,
}: {
  viewport: Viewport;
  variant?: string;
  form: PropsForm;
  cloud?: CloudState;
  /** Whether the live screens show the edit. */
  edited?: boolean;
  /** Whether the edit waits for its render, which the status names. */
  updating?: boolean;
}) {
  return (
    <ViewerScreen
      id="app/viewer/branch"
      state="default"
      screen={variant === undefined ? screen : screen + "/" + variant}
      viewport={viewport}
      heading={sample.project + " · " + publication.branch}
      published
      publishedSubject={{
        label: publication.branch,
        meta: { sha: publication.sha },
        kind: "branch",
        ...(cloud === undefined ? {} : { cloud: { state: cloud } }),
      }}
      inspect={{
        panel: <PropsInspect viewport={viewport} form={form} />,
        ...(edited ? { change: heroEditChange } : {}),
        selected: "hero",
        ...(updating
          ? { status: <EditStatus status={propEditCopy.updating} /> }
          : {}),
      }}
    />
  );
}

/** The edit waits for the live screens, which start. */
export function ViewerPropsScreen({ viewport }: { viewport: Viewport }) {
  return (
    <PropsPage viewport={viewport} form="editing" cloud="starting" updating />
  );
}

/** The live screens are ready and show the edit. */
export function ViewerPropsLiveScreen({ viewport }: { viewport: Viewport }) {
  return (
    <PropsPage
      viewport={viewport}
      variant="live"
      form="editing"
      cloud="running"
      edited
    />
  );
}

/**
 * The live screens could not start: the stored screens stay, the form keeps
 * the edit and offers Try again, and no machine runs, so the bar has no
 * cloud.
 */
export function ViewerPropsFailedScreen({ viewport }: { viewport: Viewport }) {
  return <PropsPage viewport={viewport} variant="failed" form="failed" />;
}

/**
 * The workspace has no session minutes left, so no live screens start: the
 * props are read-only, and the panel says when the live screens resume.
 */
export function ViewerPropsNoMinutesScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PropsPage viewport={viewport} variant="no-minutes" form="read-only" />
  );
}

/** The catalogue's way from the branch to its prop edit. */
export function PropsEditLink() {
  return (
    <CatalogueLinks>
      <MockLink to={screen}>Edit a prop on the stored screens</MockLink>
    </CatalogueLinks>
  );
}
