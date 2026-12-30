// Route-owned main-region rendering for the persistent Mokly shell: the
// home, missing-route, and target views on the canvas, plus the title and
// active-route helpers the document scaffold and progressive navigation use.
// A target view's tabs stand in the right panel, the compact layout's entry
// bar names its entry over the canvas, and the change stepper stays mounted
// beside every view.

import { ChangeStatus } from "@mokly/ui/change-status";
import {
  HomeState,
  MissingRouteState,
  RemovedState,
} from "@mokly/ui/empty-state";
import { MainRegion } from "@mokly/ui/shell-layout";

import { resolveCatalogueSelection } from "../catalogue/entry_selection.js";

import { useCanvasLayout } from "./canvas_layout.js";
import { usePreviousVersionLabel } from "./canvas_removed_section.js";
import { framePlan } from "./canvas_stage_geometry.js";
import { useCaseFrames } from "./canvas_use_case_frames.js";
import { useUseCasePick } from "./canvas_use_case_pick.js";
import type { Catalogue } from "./catalogue.js";
import { EntryChangeStepper } from "./change_stepper.js";
import type { ShellContext } from "./context.js";
import { ShellEntryBar } from "./entry_bar.js";
import { useFrameChooser } from "./frame_chooser.js";
import { targetHead } from "./head.js";
import { homeSummary } from "./home_summary.js";
import { useShellIdentifier } from "./identifier_context.js";
import { pageComparisonEvidence } from "./page_evidence_data.js";
import { removedPreviewData, RemovedPreviewStage } from "./previews.js";
import { publicEntryStatus } from "./public_workspace.js";
import { useRetryContent } from "./retry_focus.js";
import { useShellRoot } from "./root_context.js";
import { useShellKeyAction } from "./shell_key_bindings.js";
import { focusShellPane } from "./shell_pane_focus.js";
import { TargetStage } from "./stages.js";
import { useShellStore } from "./store_context.js";
import type { RouteTarget } from "./target.js";
import { TargetPanel } from "./target_panel.js";
import { useUseCaseChoice } from "./use_case_choice.js";
import { useUseCaseInspection } from "./use_case_inspection.js";
import { ComponentWorkspace } from "./workspace.js";
import { workspaceIdentity } from "./workspace_entry.js";

/** The choice that shows every view of a use case's steps. */
const EVERY_FRAME = { dark: true, desktop: true, light: true, mobile: true };

/** One renderable Mokly shell state. */
export type ShellView =
  | { kind: "home" }
  | { kind: "missing"; requested: string }
  | { kind: "target"; target: RouteTarget };

function TargetView(props: {
  catalogue: Catalogue;
  context: ShellContext;
  fragment?: string;
  target: RouteTarget;
}) {
  const head = targetHead(props.catalogue, props.target);
  const target = props.target;
  const removed =
    target.kind === "entry" &&
    props.catalogue.removedEntries.some(
      ({ entry }) => entry.path === target.entry.path,
    );
  const preview = removed
    ? removedPreviewData(props.catalogue, props.context, target.entry)
    : undefined;
  const page =
    target.entry.kind === "page" && !removed
      ? pageComparisonEvidence(props.catalogue, target.entry.path)
      : undefined;
  const status = removed ? "Removed" : publicEntryStatus(target.entry);
  const colorScheme = useShellStore().state.selection.colorScheme;
  // A use case keeps its own Frames choice. The compact layout shows one
  // step of a use case, which the entry bar's picker picks, and names a
  // removed entry's previous version while it shows.
  const [choice, choose] = useUseCaseChoice(
    target.entry.kind === "use-case" ? target.entry.path : undefined,
    useCanvasLayout(),
  );
  const useCase = useUseCasePick(
    props.catalogue,
    removed ? undefined : target.entry,
    choice,
  );
  useFrameChooser((wanted) => {
    const { colorScheme: scheme, viewport } = wanted;
    const entry = target.entry;
    if (removed || entry.kind !== "use-case" || viewport === undefined) return;
    const { screens } = props.catalogue.publicModel;
    const frame = framePlan(useCaseFrames(screens, entry, EVERY_FRAME), wanted);
    if (!frame) return;
    if (!framePlan(useCaseFrames(screens, entry, choice), wanted)) {
      choose(scheme, true);
      choose(viewport, true);
    }
    useCase?.pick(frame);
  });
  const inspection = useUseCaseInspection({
    catalogue: props.catalogue,
    choice,
    entry: removed ? undefined : target.entry,
    owner: target.entry.path,
    picked: useCase?.picked,
  });
  const previous = usePreviousVersionLabel(preview, colorScheme);
  const stage = preview ? (
    <RemovedPreviewStage data={preview} onShown={previous.onShown} />
  ) : removed ? (
    <RemovedState kind="flow" />
  ) : (
    <TargetStage
      catalogue={props.catalogue}
      {...(props.fragment ? { fragment: props.fragment } : {})}
      target={props.target}
      useCaseChoice={choice}
      useCaseStep={useCase?.picked}
    />
  );
  return (
    <>
      <ShellEntryBar
        picker={useCase?.picker}
        quietLabel={previous.label}
        status={status ? <ChangeStatus status={status} /> : undefined}
        title={head.title}
      />
      {stage}
      <TargetPanel
        catalogue={props.catalogue}
        context={props.context}
        page={page}
        status={status}
        target={props.target}
        useCase={
          removed
            ? undefined
            : { choice, choose, highlight: inspection.highlight }
        }
      />
      {inspection.overlay}
    </>
  );
}

/** Render the only region replaced by client-side Browse navigation. */
export function ShellMain(props: {
  catalogue: Catalogue;
  context: ShellContext;
  view: ShellView;
}) {
  const elements = useShellRoot()?.elements;
  const mainId = useShellIdentifier("mb-main");
  useShellKeyAction("nextPane", () => focusShellPane(elements, 1));
  useShellKeyAction("previousPane", () => focusShellPane(elements, -1));
  const { snapshot } = useShellStore().state.route;
  const original = props.view.kind === "target" ? props.view.target : undefined;
  const held = original
    ? resolveCatalogueSelection(
        props.catalogue.publicModel,
        original.entry.path,
        snapshot,
      )
    : undefined;
  const target = original && {
    ...original,
    entry: held?.entry ?? original.entry,
  };
  // After a Try again of the catalogue, the main region takes focus.
  useRetryContent(elements?.main);
  return (
    <MainRegion id={mainId} ref={elements?.main}>
      {props.view.kind === "home" ? (
        <HomeState canvas summary={homeSummary(props.catalogue.publicModel)} />
      ) : null}
      {props.view.kind === "missing" ? (
        <MissingRouteState canvas requested={props.view.requested} />
      ) : null}
      {target ? (
        target.kind === "entry" &&
        (target.entry.kind === "screen" ||
          target.entry.kind === "component") ? (
          <ComponentWorkspace
            catalogue={props.catalogue}
            context={props.context}
            entry={target.entry}
            key={workspaceIdentity(props.catalogue, target.entry)}
          />
        ) : (
          <TargetView
            catalogue={props.catalogue}
            context={props.context}
            {...(props.context.fragment
              ? { fragment: props.context.fragment }
              : {})}
            target={target}
          />
        )
      ) : null}
      <EntryChangeStepper />
    </MainRegion>
  );
}
