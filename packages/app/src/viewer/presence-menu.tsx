import type { CSSProperties, Ref, RefObject } from "react";

import { FollowGlyph, GoToGlyph } from "./glyphs";
import { MenuBody, MenuList } from "./menu-list";
import type { MenuItem } from "./menu-list";
import { PersonAvatar } from "./presence-avatar";
import type { AvatarPerson } from "./presence-avatar";

/** A person as the bar draws them: who, their colour, and where they read. */
export interface BarPerson extends AvatarPerson {
  id: string;
  /** Where they read, as the bar words it; absent without a publication. */
  place?: string;
}

/** A menu of the people: one person's, or the list of some of them. */
export type MenuTarget =
  { kind: "person"; id: string } | { kind: "people"; ids: readonly string[] };

/**
 * The menu that the reader chose: the control that opened it, and after a
 * press on a row of its list, that row's person.
 */
export interface MenuChoice {
  control: string;
  person?: string;
}

/** The open menu: the control that opened it, and what it shows now. */
export interface OpenMenu {
  control: string;
  target: MenuTarget;
}

/** What the rows of the menus do. */
export interface MenuActions {
  /** Show a person's menu in the place of the list. */
  onPerson: (id: string) => void;
  onGoTo: (id: string) => void;
  onFollow: (id: string) => void;
}

/** The people that a menu shows, in the bar's order; none once they left. */
export function menuPeople(
  target: MenuTarget,
  people: readonly BarPerson[],
): BarPerson[] {
  const ids = target.kind === "person" ? [target.id] : target.ids;
  return people.filter((person) => ids.includes(person.id));
}

/** A person's name and place: the name of their control and of their row. */
export function personLabel(person: BarPerson): string {
  return person.place === undefined
    ? person.name
    : person.name + ", " + person.place;
}

/**
 * Who a person's menu is for: the avatar, the name and, below it, the place,
 * which wraps as the place of a row of the list does.
 */
function Identity({ person }: { person: BarPerson }) {
  return (
    <div className="fo-canvas-menu-head fo-presence-menu-head">
      <div className="fo-canvas-menu-identity">
        <PersonAvatar person={person} size="large" />
        <span className="fo-canvas-menu-who">
          <span className="fo-canvas-menu-name">{person.name}</span>
          {person.place !== undefined && (
            <span
              className="fo-canvas-menu-email fo-presence-menu-place"
              title={person.place}
            >
              {person.place}
            </span>
          )}
        </span>
      </div>
    </div>
  );
}

/**
 * A person's two items: Go to opens their place once, and Follow keeps the
 * reader in step with them. A person without a publication offers neither.
 */
function personItems(person: BarPerson, actions: MenuActions): MenuItem[] {
  if (person.place === undefined) return [];
  return [
    {
      kind: "action",
      id: "go-to",
      label: "Go to",
      glyph: <GoToGlyph />,
      onSelect: () => actions.onGoTo(person.id),
    },
    {
      kind: "action",
      id: "follow",
      label: "Follow",
      glyph: <FollowGlyph />,
      onSelect: () => actions.onFollow(person.id),
    },
  ];
}

/** The list of people: each row opens that person's menu in its place. */
function peopleItems(
  people: readonly BarPerson[],
  actions: MenuActions,
): MenuItem[] {
  return people.map((person) => ({
    kind: "person",
    id: "person:" + person.id,
    label: person.name,
    place: person.place,
    glyph: <PersonAvatar person={person} size="small" />,
    onSelect: () => actions.onPerson(person.id),
  }));
}

/** Which menu a target shows: one person's, or the list of people. */
export function menuKey(target: MenuTarget): string {
  return target.kind === "person" ? "person:" + target.id : "people";
}

/**
 * The rows of one menu: in a popover, a person's identity, then Go to and
 * Follow, or the list of people; in the panel's bottom sheet, whose title
 * names the person or the list, the rows alone. `firstRef` receives the
 * popover's first row, which takes focus as the menu opens and as a row shows
 * another menu in its place. A person with no place offers no row, so their
 * popover's body, named by them, receives it instead. `bodyRef` receives the
 * element that holds the rows.
 */
export function PresenceMenuBody({
  target,
  people,
  actions,
  sheet = false,
  firstRef,
  bodyRef,
  style,
}: {
  target: MenuTarget;
  people: readonly BarPerson[];
  actions: MenuActions;
  sheet?: boolean;
  firstRef?: RefObject<HTMLElement | null>;
  bodyRef?: Ref<HTMLDivElement>;
  style?: CSSProperties;
}) {
  const shown = menuPeople(target, people);
  const person = target.kind === "person" ? shown[0] : undefined;
  const items = person
    ? personItems(person, actions)
    : peopleItems(shown, actions);
  if (target.kind === "person" && !person) return null;
  const alone = person !== undefined && items.length === 0 && !sheet;
  return (
    <MenuBody
      key={menuKey(target)}
      first={items[0]?.id ?? ""}
      firstRef={firstRef}
      bodyRef={bodyRef}
      named={alone ? person.name : undefined}
      className={
        sheet
          ? "fo-canvas-menu-body fo-canvas-menu-sheet"
          : "fo-canvas-menu-body"
      }
      style={style}
    >
      {person && !sheet && <Identity person={person} />}
      {items.length > 0 && (
        <MenuList label={person ? person.name : "People here"} items={items} />
      )}
    </MenuBody>
  );
}
