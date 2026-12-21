import type { Screen } from "../../api/types";
import { Pending } from "../../components/page-parts";
import { PaneResource } from "../../components/resource-state";
import { appOrigin } from "../../config";
import { listScreens } from "../../data/publications";
import type { PagedItems } from "../../data/publications";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import type { ViewerSelection } from "../host";
import { shareableScreens } from "../screens";
import type { SelectionDefaults } from "../selection";
import { shareLinkState } from "../share-state";

import { PanelList } from "./panel-rows";
import type { WaitingPanelRow } from "./panel-rows";
import { Link, LinkWait } from "./share-link";

/** The row the link points at, which says so and is no button. */
const chosen = { current: true, mark: "Selected" } as const;

/**
 * The screens while they are read: the whole catalogue keeps its known name,
 * one placeholder row stands for the screens, and which row is selected is
 * the read's, so no row is a button or says Selected yet.
 */
const waitingScreens: WaitingPanelRow[] = [
  { id: "whole-catalogue", waiting: true, title: "Whole catalogue" },
  { id: "waiting", waiting: true, title: "" },
];

function ScreenChoice({
  resource,
  selected,
  selection,
  onSelect,
  onRetry,
}: {
  resource: Resource<PagedItems<Screen>>;
  selected?: string;
  selection: ViewerSelection;
  onSelect: (screen?: string) => void;
  onRetry: () => void;
}) {
  return (
    <section className="fo-ref-group">
      <span className="fo-group-label">Screen</span>
      <PaneResource
        resource={resource}
        waiting={
          <Pending label="Loading screens" labelMode="screen-reader-only">
            <PanelList
              label="Screens in this publication"
              rows={waitingScreens}
            />
          </Pending>
        }
        failure="Screens couldn’t load"
        onRetry={onRetry}
        retryTone="secondary"
      >
        {(all) => {
          // A link pins the screen and the way it is drawn together, so the
          // list holds the screens this publication draws in the reader's
          // view, with those the viewer shows through its light fallback under
          // Dark. Each other row is one button that selects it. The selected
          // screen comes from the same rule, and its row is no button: it
          // takes the neutral fill and says Selected.
          const items = shareableScreens(all.items, selection);
          return (
            <PanelList
              label="Screens in this publication"
              rows={[
                {
                  id: "whole-catalogue",
                  title: "Whole catalogue",
                  ...(selected === undefined
                    ? chosen
                    : { onChoose: () => onSelect(undefined) }),
                },
                ...items.map((screen) => ({
                  id: screen.path,
                  title: screen.title,
                  ...(selected === screen.path
                    ? chosen
                    : { onChoose: () => onSelect(screen.path) }),
                })),
              ]}
            />
          );
        }}
      </PaneResource>
    </section>
  );
}

/**
 * Whether the API answered that it cannot list this publication's screens, as
 * it does for a catalogue that an earlier Mokly release wrote. That answer says
 * that this publication has no screen list to offer, as a publication without
 * a comparison has none. Every other failure stays visible with Try again, even
 * one that each retry repeats.
 */
function screensUnavailable(screens: Resource<PagedItems<Screen>>): boolean {
  return (
    screens.status === "error" &&
    screens.error.reason === "operation-unavailable"
  );
}

/**
 * The link to what the reader is looking at, which the app composes: the
 * reference at the commit that the stage shows, or the reference alone for a
 * view sandbox that follows the head, never a publication. Sharing grants
 * nothing, so the panel says who can already open it rather than offering to
 * change that here.
 *
 * A publication with nothing to compare has no API screen selections to
 * share, and neither has one whose screens the API cannot list. So for both
 * the screen choice is not offered, and the link of the whole catalogue
 * remains. Any other failure of the screen list keeps its failed state and
 * Try again. Live screens have no screen list, so their link pins the screen
 * that the address names.
 *
 * The link waits while the address resolves, and while a named screen of a
 * publication waits for the screen list.
 */
export function SharePanel({
  projectId,
  publicationId,
  target,
  live,
  visibility,
  selection,
  defaults,
  comparable,
  onSelectScreen,
}: {
  projectId: string;
  publicationId?: string;
  /** The address the link names, from `shareTarget`. */
  target?: string;
  /** Whether the stage shows live screens. */
  live: boolean;
  visibility: "private" | "public";
  selection: ViewerSelection;
  defaults: SelectionDefaults;
  comparable: boolean;
  onSelectScreen: (screen?: string) => void;
}) {
  const screens = useResource(
    () =>
      publicationId === undefined
        ? Promise.reject(new Error("no publication"))
        : listScreens(projectId, publicationId),
    "viewer-screens:" + (publicationId ?? "none"),
    comparable && publicationId !== undefined,
  );
  const sharing = shareLinkState({
    walk: screens.state,
    selection,
    defaults,
    comparable,
    target,
    live,
    origin: appOrigin,
    visibility,
  });
  return (
    <div className="fo-panel-stack">
      {sharing.link ? (
        <Link link={sharing.link} visibility={visibility} />
      ) : (
        <Pending label="Preparing the link">
          {(name) => <LinkWait hold={name} visibility={visibility} />}
        </Pending>
      )}
      {comparable && !screensUnavailable(screens.state) && (
        <ScreenChoice
          resource={screens.state}
          selected={sharing.screen}
          selection={selection}
          onSelect={onSelectScreen}
          onRetry={screens.reload}
        />
      )}
    </div>
  );
}
