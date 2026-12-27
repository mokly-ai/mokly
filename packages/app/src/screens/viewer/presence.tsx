import { useMemo } from "react";
import type { ReactNode } from "react";

import type { CatalogueReadModel } from "@mokly/viewer";

import type {
  PresenceLocation,
  Project,
  PullRequest,
  Session,
} from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { useCompact } from "../../layout/viewport";
import { claimNavigation } from "../../navigation/navigation-id";
import { referencePath } from "../../navigation/paths";
import { viewerPage } from "../../navigation/viewer-path";
import type { Person } from "../../presence/people";
import {
  noPlace,
  opensInPlace,
  placeLabel,
  readerPlace,
  sameScreens,
  shownPlace,
} from "../../presence/place";
import type { ReaderPlace } from "../../presence/place";
import type { ProjectPresence } from "../../presence/store";
import {
  usePresenceBar,
  usePresencePage,
  useProjectPresence,
} from "../../presence/use-presence";
import type { BarPlacement } from "../../viewer/bar";
import type { ViewerEntry } from "../../viewer/entry";
import type { ViewerSelection } from "../../viewer/host";
import { memberAccess } from "../../viewer/member-access";
import type { PeopleMenu } from "../../viewer/menus";
import { ViewerPanel } from "../../viewer/panel";
import type { PresenceSlotInput } from "../../viewer/presence-control";
import { usePresenceMenu } from "../../viewer/presence-controls";
import { PresenceMenuBody, menuPeople } from "../../viewer/presence-menu";
import type { BarPerson, OpenMenu } from "../../viewer/presence-menu";
import { viewerHref } from "../../viewer/selection";
import type { PanelId } from "../../viewer/selection";
import { shownCommit, startingCommit } from "../../viewer/shown-commit";

import type { ViewerAddressState } from "./address-state";

/** What the viewer screen gives its presence. */
export interface ViewerPresenceInput {
  session: Session | undefined;
  project: Project;
  entry: ViewerEntry;
  /** The reference that the viewer shows, from `shownRef`. */
  publicationRef?: PublicationRef;
  /** The pull request that the route's address names, once it is read. */
  pullRequest?: PullRequest;
  address: ViewerAddressState;
  /** The index of the shown screens, which names each screen by its title. */
  index?: CatalogueReadModel;
  placement: BarPlacement;
  /** The menu of the people from the bar's one open menu. */
  menu: PeopleMenu;
  /** Whether a menu of the bar is open, one of the people's or another. */
  menuOpen: boolean;
  /** Write a selection and an overlay to this page's address. */
  go: (
    next: { selection: ViewerSelection; panel?: PanelId },
    push: boolean,
  ) => void;
  /** Open another page of the application. */
  open: (href: string) => void;
}

/** Each entry's title, by its path, from the catalogue that the stage shows. */
function catalogueTitles(index?: CatalogueReadModel): Map<string, string> {
  if (index === undefined) return new Map();
  const { screens, pages, documents, useCases, components } = index;
  return new Map(
    [...screens, ...pages, ...documents, ...useCases, ...components].map(
      ({ path, title }) => [path, title],
    ),
  );
}

/**
 * Where the reader's page is: undefined while it resolves; ready with the
 * reference and the commit of the screens that the stage shows, stored or
 * live, and the selection; pending with the commit that a view sandbox opens
 * while it starts; else absent. The live screens of an agent branch name its
 * branch and no commit.
 */
function useReaderPlace(input: ViewerPresenceInput): ReaderPlace | undefined {
  const page = {
    entry: input.entry,
    reference: input.publicationRef,
    pullRequest: input.pullRequest,
  };
  const shown = shownCommit(page);
  const opened = shown === null ? startingCommit(page) : null;
  const screens = shown ?? opened;
  const kind =
    shown === undefined || opened === undefined
      ? undefined
      : shown
        ? "ready"
        : opened
          ? "pending"
          : "absent";
  const { screen, viewport, scheme } = input.address.state.selection;
  const branch = screens?.branch;
  const pullRequest = screens?.pullRequest;
  const commit = screens?.commit;
  return useMemo(() => {
    if (kind === undefined) return undefined;
    if (kind === "absent" || branch === undefined || pullRequest === undefined)
      return noPlace;
    return readerPlace(kind, {
      commit: commit ?? null,
      branch,
      pullRequest,
      selection: { screen, viewport, scheme },
    });
  }, [kind, branch, pullRequest, commit, screen, viewport, scheme]);
}

/**
 * Open the person's reference at their commit, with their screen, viewport
 * and scheme. A page whose stage shows the same screens on the same
 * reference opens them in place and keeps its address. The reader's view,
 * search and tags stay on the same screens. The address belongs to the
 * navigation that presence gives, also when a question holds the change.
 */
function placeOpener(
  input: ViewerPresenceInput,
  page: ReaderPlace | undefined,
) {
  return (location: PresenceLocation, navigation: string) => {
    const { state, defaults, panel, pathname, search } = input.address;
    const { workspaceSlug, slug } = input.project;
    const ref: PublicationRef =
      location.pullRequest === null
        ? { kind: "branch", name: location.branch }
        : { kind: "pull-request", number: location.pullRequest };
    const [path, query] = referencePath(
      workspaceSlug,
      slug,
      ref,
      location.commit,
    ).split("?");
    const here = viewerPage(pathname, search);
    const named = new URLSearchParams(here.query);
    const inPlace =
      opensInPlace(page, location) ||
      (here.path === path &&
        named.get("branch") === new URLSearchParams(query).get("branch") &&
        named.get("commit") === location.commit);
    const reader = shownPlace(page);
    const same = reader && sameScreens(reader, location);
    const selection: ViewerSelection = {
      view: same ? state.selection.view : "all",
      screen: location.screenPath ?? undefined,
      viewport: location.viewport,
      scheme: location.colorScheme,
      search: same ? state.selection.search : "",
      tags: same ? state.selection.tags : [],
    };
    const href = inPlace
      ? viewerHref(pathname, { selection, panel }, defaults, search)
      : viewerHref(path, { selection }, defaults, query);
    claimNavigation(href, navigation);
    if (inPlace) input.go({ selection, panel }, false);
    else input.open(href);
  };
}

function barPerson(
  person: Person,
  reader: PresenceLocation | null,
  titles: ReadonlyMap<string, string>,
): BarPerson {
  const { id, name, color, location } = person;
  return location
    ? { id, name, color, place: placeLabel(location, reader, titles) }
    : { id, name, color };
}

/**
 * The viewer screen's presence: the project's presence for a member, the
 * reader's place that it sends, the people that the bar draws with the menu
 * that is open, and that menu as the panel's bottom sheet on a touch
 * viewport. A menu shows the current people of its control. It closes when
 * its control goes, while the channel reconnects, when an overlay opens and
 * when the bar changes composition. The bar shows whom the reader follows
 * for as long as Follow lasts, also while that person's tabs are away.
 */
export function useViewerPresence(input: ViewerPresenceInput): {
  store: ProjectPresence | undefined;
  slot: PresenceSlotInput | undefined;
  sheet: ReactNode;
} {
  const { session, project, index, placement } = input;
  const store = useProjectPresence(
    project.id,
    session?.user.id,
    memberAccess(session, project),
  );
  const place = useReaderPlace(input);
  usePresencePage(store, place, placeOpener(input, place));
  const bar = usePresenceBar(store);
  const titles = useMemo(() => catalogueTitles(index), [index]);
  const reader = shownPlace(place) ?? null;
  const people = useMemo(
    () => bar.people.map((person) => barPerson(person, reader, titles)),
    [bar.people, reader, titles],
  );
  const following = bar.following;
  const overlaid = input.address.settingsRequested || input.address.panel;
  const shown = usePresenceMenu(
    people,
    {
      compact: placement.compact,
      following: following !== undefined,
      closed: bar.reconnecting || Boolean(overlaid),
    },
    input.menu,
  );
  const touch = useCompact();
  if (!store) return { store, slot: undefined, sheet: undefined };
  const close = () => input.menu.choose(undefined);
  const slot: PresenceSlotInput = {
    people,
    reconnecting: bar.reconnecting,
    following,
    menu: shown,
    menuOpen: input.menuOpen,
    onMenu: input.menu.choose,
    onGoTo: (id) => {
      close();
      store.goTo(id);
    },
    onFollow: (id) => {
      close();
      store.startFollowing(id);
    },
    onStop: () => store.stopFollowing(),
  };
  const sheet = shown && touch && (
    <PresenceSheet slot={slot} menu={shown} onClose={close} />
  );
  return { store, slot, sheet: sheet || undefined };
}

/**
 * A menu of the people on a touch viewport: the registered panel's bottom
 * sheet, titled with the person and their place or with People here, whose
 * rows are 44px touch targets.
 */
function PresenceSheet({
  slot,
  menu,
  onClose,
}: {
  slot: PresenceSlotInput;
  menu: OpenMenu;
  onClose: () => void;
}) {
  const [person] =
    menu.target.kind === "person" ? menuPeople(menu.target, slot.people) : [];
  return (
    <ViewerPanel
      id="presence"
      title={person ? person.name : "People here"}
      subtitle={person?.place}
      onClose={onClose}
    >
      <PresenceMenuBody
        target={menu.target}
        people={slot.people}
        actions={{
          onPerson: (person) => slot.onMenu({ control: menu.control, person }),
          onGoTo: slot.onGoTo,
          onFollow: slot.onFollow,
        }}
        sheet
      />
    </ViewerPanel>
  );
}
