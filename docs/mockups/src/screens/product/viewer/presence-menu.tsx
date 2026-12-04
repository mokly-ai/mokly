import { MockLink } from "@mokly/mokly";

import type { PresencePerson } from "../../../fixtures/presence";

import { Menu, Popover } from "./account-menu";
import { FollowGlyph, GoToGlyph } from "./glyphs";
import { PersonAvatar, placeOf } from "./presence-person";

/**
 * The menus that the people in the bar open, drawn from the parts of the
 * account menu: a popover in the package's surface chrome on a pointer
 * viewport, and the rows of the registered panel's bottom sheet on a touch
 * one. A person's menu names them and where they are, then offers Go to and
 * Follow. The list of people names each one with their place, and each row
 * opens that person's menu.
 */

/** The drawing of a person's open menu, which each row of the list opens. */
export const personMenuPath = "product/viewer/standalone/person-menu";

/** The drawing of the list of people, a state of the person's menu. */
export const peoplePath = personMenuPath + "/people";

/** Where a person's menu leads: the drawings of Go to and of Follow. */
export interface PersonDestinations {
  goTo: string;
  follow: string;
}

/** Who the menu is for: the avatar, the name and the place. */
function Identity({
  person,
  reader,
}: {
  person: PresencePerson;
  reader: string | undefined;
}) {
  return (
    <div className="fo-canvas-menu-head fo-presence-menu-head">
      <div className="fo-canvas-menu-identity">
        <PersonAvatar person={person} size="large" />
        <span className="fo-canvas-menu-who">
          <span className="fo-canvas-menu-name">{person.name}</span>
          <span className="fo-canvas-menu-email">
            {placeOf(person, reader)}
          </span>
        </span>
      </div>
    </div>
  );
}

/**
 * A person's two items: Go to opens their reference, screen and viewport
 * once, and Follow keeps the reader's view in step with theirs. A popover
 * marks Go to, the row the keyboard opens on.
 */
function PersonItems({
  person,
  to,
  marked,
}: {
  person: PresencePerson;
  to: PersonDestinations;
  marked: boolean;
}) {
  return (
    <Menu
      label={person.name}
      marked={marked ? "go-to" : undefined}
      rows={[
        { id: "go-to", label: "Go to", glyph: <GoToGlyph />, to: to.goTo },
        {
          id: "follow",
          label: "Follow",
          glyph: <FollowGlyph />,
          to: to.follow,
        },
      ]}
    />
  );
}

/** A person's menu, open under their avatar. */
export function PersonMenu({
  person,
  reader,
  to,
}: {
  person: PresencePerson;
  reader: string | undefined;
  to: PersonDestinations;
}) {
  return (
    <Popover label={person.name}>
      <Identity person={person} reader={reader} />
      <PersonItems person={person} to={to} marked />
    </Popover>
  );
}

/**
 * A person's items in the phone's bottom sheet, whose title and subtitle
 * name the person and their place, so the sheet draws no identity of its
 * own. Each row is a 44px touch target.
 */
export function PersonSheetRows({
  person,
  to,
}: {
  person: PresencePerson;
  to: PersonDestinations;
}) {
  return (
    <div className="fo-canvas-menu-body fo-canvas-menu-sheet">
      <PersonItems person={person} to={to} marked={false} />
    </div>
  );
}

/**
 * The list of people: each row's avatar in the glyph column, the name, and
 * the place in muted ink at the row's end. Each row opens that person's
 * menu.
 */
function PeopleItems({
  people,
  reader,
  marked,
}: {
  people: readonly PresencePerson[];
  reader: string | undefined;
  marked: boolean;
}) {
  const [first] = people;
  return (
    <div className="fo-canvas-menu-list" role="menu" aria-label="People here">
      {people.map((person) => (
        <MockLink
          key={person.key}
          className={
            "fo-canvas-menu-row fo-presence-menu-row" +
            (marked && person === first ? " fo-canvas-menu-row-marked" : "")
          }
          to={personMenuPath}
          role="menuitem"
        >
          <span className="fo-canvas-menu-glyph">
            <PersonAvatar person={person} size="small" />
          </span>
          <span className="fo-canvas-menu-text">{person.name}</span>
          <span className="fo-presence-menu-place">
            {placeOf(person, reader)}
          </span>
        </MockLink>
      ))}
    </div>
  );
}

/** The list of people, open under the overflow or the compact control. */
export function PeopleMenu({
  people,
  reader,
}: {
  people: readonly PresencePerson[];
  reader: string | undefined;
}) {
  return (
    <Popover label="People here">
      <PeopleItems people={people} reader={reader} marked />
    </Popover>
  );
}

/** The list of people in the phone's bottom sheet, titled People here. */
export function PeopleSheetRows({
  people,
  reader,
}: {
  people: readonly PresencePerson[];
  reader: string | undefined;
}) {
  return (
    <div className="fo-canvas-menu-body fo-canvas-menu-sheet">
      <PeopleItems people={people} reader={reader} marked={false} />
    </div>
  );
}
