/**
 * The menus that the people in the bar open. A person's menu names them and
 * their place, then offers Go to, which opens their place once, and Follow,
 * which keeps the reader's view in step with theirs. A person whose page
 * shows no publication has no place, so their menu offers neither. The list
 * of people names each person and their place, and each row opens that
 * person's menu.
 *
 * A popover draws the surface with the person's identity. A host that opens
 * the menus in its own bottom sheet draws the `sheet` form, the rows alone,
 * because the sheet's title names the person, and each row is a 44px touch
 * target. The arrow keys, Home and End move focus between the rows, and
 * Escape and Tab reach the host through `onClose`.
 */

import type { KeyboardEvent, ReactNode, Ref } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";
import { PersonAvatar, type Person } from "../person-avatar/person-avatar.js";

/** A person in the bar: another reader, with the place that they look at. */
export interface PresencePerson extends Person {
  /** Names the person across their tabs. */
  id: string;
  /**
   * Where they look, as the bar words it, such as `Home` or `Home · #1`.
   * Absent while their page shows no publication.
   */
  place?: string | undefined;
}

/** Where a menu stands: in a popover under its control, or in a sheet. */
export type AvatarMenuPresentation = "popover" | "sheet";

/** The row that a key moves focus to, or undefined for another key. */
function nextRow(rows: readonly HTMLElement[], key: string, from: number) {
  const last = rows.length - 1;
  if (key === "ArrowDown") return rows[from >= last ? 0 : from + 1];
  if (key === "ArrowUp") return rows[from <= 0 ? last : from - 1];
  if (key === "Home") return rows[0];
  if (key === "End") return rows[last];
  return undefined;
}

/** Move focus between the rows of a menu, and close it on Escape and Tab. */
function menuKeys(onClose: (() => void) | undefined) {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape" || event.key === "Tab") {
      if (event.key === "Escape") event.preventDefault();
      onClose?.();
      return;
    }
    const rows = [
      ...event.currentTarget.querySelectorAll<HTMLElement>("[role='menuitem']"),
    ];
    const from = rows.findIndex((row) => row === event.target);
    const target = nextRow(rows, event.key, from);
    if (!target) return;
    event.preventDefault();
    target.focus();
  };
}

/** One row of a menu: a button with its glyph and its words. */
function MenuRow({
  children,
  glyph,
  label,
  onSelect,
  rowRef,
}: {
  children: ReactNode;
  glyph: ReactNode;
  /** The row's name, when its words do not name it whole. */
  label?: string | undefined;
  onSelect(): void;
  rowRef?: Ref<HTMLButtonElement> | undefined;
}) {
  return (
    <button
      aria-label={label}
      className="mbk-avatar-menu-row mbk-reset"
      onClick={onSelect}
      ref={rowRef}
      role="menuitem"
      tabIndex={-1}
      type="button"
    >
      <span className="mbk-avatar-menu-glyph mbk-reset">{glyph}</span>
      {children}
    </button>
  );
}

/** Who a person's menu is for: the avatar, the name and the place. */
function Identity({ person }: { person: PresencePerson }) {
  return (
    <div className="mbk-avatar-menu-head mbk-reset">
      <PersonAvatar person={person} size="large" />
      <span className="mbk-avatar-menu-who mbk-reset">
        <span className="mbk-avatar-menu-name mbk-reset">{person.name}</span>
        {person.place === undefined ? null : (
          <span className="mbk-avatar-menu-place mbk-reset">
            {person.place}
          </span>
        )}
      </span>
    </div>
  );
}

/** A person's menu: their identity in a popover, then Go to and Follow. */
export function AvatarMenu({
  firstRowRef,
  onClose,
  onFollow,
  onGoTo,
  person,
  popoverRef,
  presentation = "popover",
}: {
  /** Receives the first row, which takes focus when the menu opens. */
  firstRowRef?: Ref<HTMLButtonElement> | undefined;
  /** Hears of Escape and Tab, which close the menu. */
  onClose?: (() => void) | undefined;
  onFollow(): void;
  onGoTo(): void;
  person: PresencePerson;
  /** Receives the popover so the host can focus it when it has no actions. */
  popoverRef?: Ref<HTMLDivElement> | undefined;
  presentation?: AvatarMenuPresentation | undefined;
}) {
  const popover = presentation === "popover";
  const identityOnly = popover && person.place === undefined;
  return (
    <div
      aria-label={identityOnly ? person.name : undefined}
      className="mbk-avatar-menu mbk-reset"
      data-presentation={presentation}
      onKeyDownCapture={menuKeys(onClose)}
      ref={popover ? popoverRef : undefined}
      role={identityOnly ? "dialog" : undefined}
      tabIndex={identityOnly ? -1 : undefined}
    >
      {popover ? <Identity person={person} /> : null}
      {person.place === undefined ? null : (
        <div
          aria-label={person.name}
          className="mbk-avatar-menu-list mbk-reset"
          role="menu"
        >
          <MenuRow
            glyph={<CanvasIcon name="go-to" size={16} />}
            onSelect={onGoTo}
            rowRef={firstRowRef}
          >
            Go to
          </MenuRow>
          <MenuRow
            glyph={<CanvasIcon name="follow" size={16} />}
            onSelect={onFollow}
          >
            Follow
          </MenuRow>
        </div>
      )}
    </div>
  );
}

/**
 * The list of people. A place moves beneath the name when the two do not
 * fit on one line. A press on a row hears of its person.
 */
export function PeopleMenu({
  firstRowRef,
  onClose,
  onPerson,
  people,
  presentation = "popover",
}: {
  /** Receives the first row, which takes focus when the list opens. */
  firstRowRef?: Ref<HTMLButtonElement> | undefined;
  /** Hears of Escape and Tab, which close the list. */
  onClose?: (() => void) | undefined;
  /** Hears of the person whose row the reader pressed. */
  onPerson(id: string): void;
  people: readonly PresencePerson[];
  presentation?: AvatarMenuPresentation | undefined;
}) {
  return (
    <div className="mbk-avatar-menu mbk-reset" data-presentation={presentation}>
      <div
        aria-label="People here"
        className="mbk-avatar-menu-list mbk-reset"
        onKeyDownCapture={menuKeys(onClose)}
        role="menu"
      >
        {people.map((person, index) => (
          <MenuRow
            glyph={<PersonAvatar person={person} size="small" />}
            key={person.id}
            label={
              person.place === undefined
                ? person.name
                : `${person.name}, ${person.place}`
            }
            onSelect={() => onPerson(person.id)}
            rowRef={index === 0 ? firstRowRef : undefined}
          >
            <span className="mbk-avatar-menu-labels mbk-reset">
              <span className="mbk-avatar-menu-text mbk-reset">
                {person.name}
              </span>
              {person.place === undefined ? null : (
                <span className="mbk-avatar-menu-place mbk-reset">
                  {person.place}
                </span>
              )}
            </span>
          </MenuRow>
        ))}
      </div>
    </div>
  );
}
