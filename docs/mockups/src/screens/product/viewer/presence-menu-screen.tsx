import type { ReactNode } from "react";

import { MockLink } from "@mokly/mokly";
import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/viewer-canvas-presence-menu.css";
import { CatalogueLinks } from "../../../components/catalogue-links";
import {
  listedPerson,
  manyPeople,
  menuPerson,
} from "../../../fixtures/presence";
import type { PresencePerson } from "../../../fixtures/presence";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import { ViewerChrome } from "./chrome";
import {
  listedMenuPath,
  manyPath,
  peoplePath,
  personDestinations,
  personMenuPath,
} from "./presence-destinations";
import {
  PeopleMenu,
  PeopleSheetRows,
  PersonMenu,
  PersonSheetRows,
  peopleLabel,
} from "./presence-menu";
import { placeOf } from "./presence-person";
import type { BarPresence } from "./presence-person";
import { fullStack, openControl } from "./presence-stack";
import { ViewerPanelScreen } from "./screen";

/** The full bar, whose open control places the full bar's menu. */
const fullBar = { compact: false } as const;

/** The bar beneath a menu: many people, with the menu's control open. */
function menuPresence(menu: PresencePerson | "people"): BarPresence {
  return { people: manyPeople, menu };
}

/** Where a person's menu leads in the catalogue, in the order of its items. */
function PersonLinks({ person }: { person: PresencePerson }) {
  const { goTo, follow } = personDestinations(person);
  return (
    <CatalogueLinks>
      {goTo !== undefined && (
        <MockLink to={goTo}>{"Go to: " + placeOf(person, undefined)}</MockLink>
      )}
      {follow !== undefined && (
        <MockLink to={follow}>{"Follow: following " + person.name}</MockLink>
      )}
      <MockLink to={manyPath}>Many people</MockLink>
    </CatalogueLinks>
  );
}

/** The menus that the list's rows open in the catalogue, in the list's order. */
function PeopleLinks() {
  return (
    <CatalogueLinks>
      {manyPeople.map((person) => {
        const { menu } = personDestinations(person);
        return (
          menu !== undefined && (
            <MockLink key={person.key} to={menu}>
              {person.name + "’s menu"}
            </MockLink>
          )
        );
      })}
      <MockLink to={manyPath}>Many people</MockLink>
    </CatalogueLinks>
  );
}

/**
 * One open menu over the ready viewer. A desktop drawing draws both bars for
 * the switch in `viewer-bar.css` to show one, so it opens the full bar's
 * menu under the full bar's open control and the compact bar's under the
 * compact control, each in a layer that only its composition shows. Both
 * are non-modal popovers, so the viewer beneath keeps its heading and
 * landmark. `viewer-canvas-presence-menu.css` stands each layer under its
 * open control; the class of the full bar's layer names that control for a
 * browser without anchor positioning.
 */
function MenuOverViewer({
  viewport,
  screen,
  presence,
  full,
  compact,
}: {
  viewport: Viewport;
  screen: string;
  presence: BarPresence;
  full: ReactNode;
  compact: ReactNode;
}) {
  const under =
    openControl(fullBar, presence) === "others"
      ? "fo-presence-menu-overflow"
      : "fo-presence-menu-avatar";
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
          under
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
 * A person's menu: who and where, then Go to and Follow. The full bar opens
 * it under the person's avatar, or, for a person in the overflow, in the
 * list's place under the overflow. The compact bar's control opens the list
 * of people first, so its layer draws the menu in the list's place. A phone
 * opens the menu as the panel's bottom sheet over the inert viewer, titled
 * with the person and their place, whose rows are 44px touch targets.
 */
function PersonMenuScreen({
  viewport,
  person,
  screen,
}: {
  viewport: Viewport;
  person: PresencePerson;
  screen: string;
}) {
  const presence = menuPresence(person);
  if (viewport === "mobile")
    return (
      <>
        <ViewerPanelScreen
          id={personMenuPath}
          state="default"
          viewport={viewport}
          title={person.name}
          subtitle={placeOf(person, undefined)}
          close={manyPath}
          screen={screen}
          presence={presence}
        >
          <PersonSheetRows person={person} />
        </ViewerPanelScreen>
        <PersonLinks person={person} />
      </>
    );
  const popover =
    openControl(fullBar, presence) === "others" ? peopleLabel : person.name;
  return (
    <>
      <MenuOverViewer
        viewport={viewport}
        screen={screen}
        presence={presence}
        full={
          <PersonMenu person={person} reader={undefined} popover={popover} />
        }
        compact={
          <PersonMenu
            person={person}
            reader={undefined}
            popover={peopleLabel}
          />
        }
      />
      <PersonLinks person={person} />
    </>
  );
}

/** Alex's menu, open under Alex's avatar. */
export function ViewerPersonMenuScreen({ viewport }: { viewport: Viewport }) {
  return (
    <PersonMenuScreen
      viewport={viewport}
      person={menuPerson}
      screen={personMenuPath}
    />
  );
}

/**
 * Jordan Lee's menu, which their row in the list opens in the list's place,
 * under the overflow on the full bar and under the compact bar's control.
 */
export function ViewerListedMenuScreen({ viewport }: { viewport: Viewport }) {
  return (
    <PersonMenuScreen
      viewport={viewport}
      person={listedPerson}
      screen={listedMenuPath}
    />
  );
}

/**
 * The list of people. The full bar's overflow lists the people its stack has
 * no room for, and the compact bar's control lists everyone. A phone opens
 * the list as the panel's bottom sheet, titled People here. Each row opens
 * that person's menu.
 */
export function ViewerPeopleMenuScreen({ viewport }: { viewport: Viewport }) {
  const presence = menuPresence("people");
  if (viewport === "mobile")
    return (
      <>
        <ViewerPanelScreen
          id={personMenuPath}
          state="default"
          viewport={viewport}
          title={peopleLabel}
          close={manyPath}
          screen={peoplePath}
          presence={presence}
        >
          <PeopleSheetRows people={manyPeople} reader={undefined} />
        </ViewerPanelScreen>
        <PeopleLinks />
      </>
    );
  return (
    <>
      <MenuOverViewer
        viewport={viewport}
        screen={peoplePath}
        presence={presence}
        full={
          <PeopleMenu people={manyPeople.slice(fullStack)} reader={undefined} />
        }
        compact={<PeopleMenu people={manyPeople} reader={undefined} />}
      />
      <PeopleLinks />
    </>
  );
}
