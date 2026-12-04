import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/viewer-canvas-presence.css";
import { CatalogueLinks } from "../../../components/catalogue-links";
import { manyPeople, menuPerson } from "../../../fixtures/presence";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import { ViewerChrome } from "./chrome";
import {
  PeopleMenu,
  PeopleSheetRows,
  PersonMenu,
  PersonSheetRows,
  peoplePath,
  personMenuPath,
} from "./presence-menu";
import type { PersonDestinations } from "./presence-menu";
import { placeOf } from "./presence-person";
import type { BarPresence } from "./presence-person";
import { followingPath, manyPath } from "./presence-screen";
import { fullStack } from "./presence-stack";
import { ViewerPanelScreen } from "./screen";

/** The bar beneath the menus: many people, the stack with its overflow. */
const presence: BarPresence = { people: manyPeople };

/**
 * Where Alex's menu leads: Go to opens the pull request that Alex reads, and
 * Follow the drawing of following Alex there.
 */
const destinations: PersonDestinations = {
  goTo: "product/viewer/pull-request",
  follow: followingPath,
};

/** Where the menus' items lead in the catalogue, in their order. */
function MenuLinks() {
  return (
    <CatalogueLinks>
      <MockLink to={destinations.goTo}>Go to: the pull request</MockLink>
      <MockLink to={destinations.follow}>Follow: following Alex</MockLink>
      <MockLink to={manyPath}>Many people</MockLink>
    </CatalogueLinks>
  );
}

/**
 * One open menu over the ready viewer. A desktop drawing draws both bars for
 * the switch in `viewer-bar.css` to show one, so it opens the full bar's
 * menu under its control and the compact bar's under the compact control,
 * each in a layer that only its composition shows. Both are non-modal
 * popovers, so the viewer beneath keeps its heading and landmark.
 */
function MenuOverViewer({
  viewport,
  screen,
  full,
  compact,
  place,
}: {
  viewport: Viewport;
  screen: string;
  full: ReactNode;
  compact: ReactNode;
  /** The class that places the full bar's menu under its control. */
  place: "fo-presence-menu-person" | "fo-presence-menu-people";
}) {
  return (
    <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
      <ViewerChrome
        viewport={viewport}
        heading={sample.project + " · " + publication.branch}
        published
        presence={presence}
      />
      <div
        className={
          "fo-canvas-menu-layer fo-presence-menu-layer fo-full-bar-only " +
          place
        }
      >
        {full}
      </div>
      <div className="fo-canvas-menu-layer fo-presence-menu-layer fo-compact-bar-only">
        {compact}
      </div>
    </div>
  );
}

/**
 * Alex's menu, open under Alex's avatar: who and where, then Go to and
 * Follow. The compact bar's control opens the list of people first, so its
 * layer draws the menu that a row of that list opens. A phone opens the menu
 * as the panel's bottom sheet over the inert viewer, titled with the person
 * and their place, whose rows are 44px touch targets.
 */
export function ViewerPersonMenuScreen({ viewport }: { viewport: Viewport }) {
  if (viewport === "mobile")
    return (
      <>
        <ViewerPanelScreen
          id={personMenuPath}
          state="default"
          viewport={viewport}
          title={menuPerson.name}
          subtitle={placeOf(menuPerson, undefined)}
          close={manyPath}
          screen={personMenuPath}
          presence={presence}
        >
          <PersonSheetRows person={menuPerson} to={destinations} />
        </ViewerPanelScreen>
        <MenuLinks />
      </>
    );
  const menu = (
    <PersonMenu person={menuPerson} reader={undefined} to={destinations} />
  );
  return (
    <>
      <MenuOverViewer
        viewport={viewport}
        screen={personMenuPath}
        full={menu}
        compact={menu}
        place="fo-presence-menu-person"
      />
      <MenuLinks />
    </>
  );
}

/**
 * The list of people. The full bar's overflow lists the people its stack has
 * no room for, and the compact bar's control lists everyone. A phone opens
 * the list as the panel's bottom sheet, titled People here. Each row opens
 * that person's menu.
 */
export function ViewerPeopleMenuScreen({ viewport }: { viewport: Viewport }) {
  if (viewport === "mobile")
    return (
      <>
        <ViewerPanelScreen
          id={personMenuPath}
          state="default"
          viewport={viewport}
          title="People here"
          close={manyPath}
          screen={peoplePath}
          presence={presence}
        >
          <PeopleSheetRows people={manyPeople} reader={undefined} />
        </ViewerPanelScreen>
        <MenuLinks />
      </>
    );
  return (
    <>
      <MenuOverViewer
        viewport={viewport}
        screen={peoplePath}
        full={
          <PeopleMenu people={manyPeople.slice(fullStack)} reader={undefined} />
        }
        compact={<PeopleMenu people={manyPeople} reader={undefined} />}
        place="fo-presence-menu-people"
      />
      <MenuLinks />
    </>
  );
}
