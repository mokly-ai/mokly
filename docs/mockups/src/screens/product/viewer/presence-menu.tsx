import type { PresencePerson } from "../../../fixtures/presence";

import { Popover } from "./account-menu";
import { FollowGlyph, GoToGlyph } from "./glyphs";
import { Menu, MenuRow } from "./menu-rows";
import { personDestinations } from "./presence-destinations";
import { PersonAvatar, placeOf } from "./presence-person";

/**
 * The menus that the people in the bar open, drawn from the parts of the
 * account menu: a popover in the package's surface chrome on a pointer
 * viewport, and the rows of the registered panel's bottom sheet on a touch
 * one. A person's menu names them and where they are, then offers Go to and
 * Follow. The list of people names each one with their place, and each row
 * opens that person's menu in the list's place. Each row and each item leads
 * through `presence-destinations.ts` to a drawing of its own person, or
 * nowhere where no drawing shows that person's outcome.
 */

/** The name of the list's popover and of the list itself. */
export const peopleLabel = "People here";

/**
 * Who the menu is for: the avatar, the name and, below it, the place, which
 * wraps as the place of a row of the list does.
 */
function Identity({
  person,
  reader,
}: {
  person: PresencePerson;
  reader: string | undefined;
}) {
  const place = placeOf(person, reader);
  return (
    <div className="fo-canvas-menu-head fo-presence-menu-head">
      <div className="fo-canvas-menu-identity">
        <PersonAvatar person={person} size="large" />
        <span className="fo-canvas-menu-who">
          <span className="fo-canvas-menu-name">{person.name}</span>
          <span
            className="fo-canvas-menu-email fo-presence-menu-place"
            title={place}
          >
            {place}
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
  marked,
}: {
  person: PresencePerson;
  marked: boolean;
}) {
  const { goTo, follow } = personDestinations(person);
  return (
    <Menu
      label={person.name}
      marked={marked ? "go-to" : undefined}
      rows={[
        { id: "go-to", label: "Go to", glyph: <GoToGlyph />, to: goTo },
        { id: "follow", label: "Follow", glyph: <FollowGlyph />, to: follow },
      ]}
    />
  );
}

/**
 * A person's menu, open under the control that opened it: their avatar, or
 * the control of the list whose row opened it in the list's place. The
 * popover takes the name of that control's menu, as the live popover does.
 */
export function PersonMenu({
  person,
  reader,
  popover,
}: {
  person: PresencePerson;
  reader: string | undefined;
  popover: string;
}) {
  return (
    <Popover label={popover}>
      <Identity person={person} reader={reader} />
      <PersonItems person={person} marked />
    </Popover>
  );
}

/**
 * A person's items in the phone's bottom sheet, whose title and subtitle
 * name the person and their place, so the sheet draws no identity of its
 * own. Each row is a 44px touch target.
 */
export function PersonSheetRows({ person }: { person: PresencePerson }) {
  return (
    <div className="fo-canvas-menu-body fo-canvas-menu-sheet">
      <PersonItems person={person} marked={false} />
    </div>
  );
}

/**
 * The list of people: each row's avatar in the glyph column, the name, and
 * the place in muted ink, at the row's end while both fit on one line and
 * else below the name. Each row opens that person's menu.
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
    <div className="fo-canvas-menu-list" role="menu" aria-label={peopleLabel}>
      {people.map((person) => (
        <MenuRow
          key={person.key}
          row={{ to: personDestinations(person).menu }}
          className={
            "fo-canvas-menu-row fo-presence-menu-row" +
            (marked && person === first ? " fo-canvas-menu-row-marked" : "")
          }
        >
          <span className="fo-canvas-menu-glyph">
            <PersonAvatar person={person} size="small" />
          </span>
          <span className="fo-presence-menu-labels">
            <span className="fo-canvas-menu-text">{person.name}</span>
            <span
              className="fo-presence-menu-place"
              title={placeOf(person, reader)}
            >
              {placeOf(person, reader)}
            </span>
          </span>
        </MenuRow>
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
    <Popover label={peopleLabel}>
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
