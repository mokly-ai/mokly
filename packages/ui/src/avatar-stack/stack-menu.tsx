import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import {
  AvatarMenu,
  PeopleMenu,
  type PresencePerson,
} from "../avatar-menu/avatar-menu.js";

interface OpenMenu {
  control: string;
  person?: string;
}

function personFor(
  control: string,
  people: readonly PresencePerson[] | undefined,
  personId?: string,
): PresencePerson | undefined {
  if (personId !== undefined) return people?.find(({ id }) => id === personId);
  return control !== "others" && people?.length === 1 ? people[0] : undefined;
}

/** Keep a popover under its control and read the people that control now names. */
export function useStackMenu({
  menuPeople,
  onFollow,
  onGoTo,
  overflowFocus,
}: {
  menuPeople: ReadonlyMap<string, readonly PresencePerson[]>;
  onFollow(id: string): void;
  onGoTo(id: string): void;
  overflowFocus: string | undefined;
}) {
  const root = useRef<HTMLDivElement>(null);
  const controls = useRef(new Map<string, HTMLButtonElement>());
  const firstRow = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenMenu>();
  const people = open ? menuPeople.get(open.control) : undefined;
  const person = open && personFor(open.control, people, open.person);
  const shown =
    people && (open?.person === undefined || person) ? open : undefined;
  const personId = person?.id;
  const identityOnly = person !== undefined && person.place === undefined;

  const restoreOverflowFocus = useRef(false);
  const overflowRef = useCallback((element: HTMLSpanElement | null) => {
    if (!element) return;
    return () => {
      restoreOverflowFocus.current = element.contains(
        element.ownerDocument.activeElement,
      );
    };
  }, []);
  useLayoutEffect(() => {
    if (restoreOverflowFocus.current && overflowFocus)
      controls.current.get(overflowFocus)?.focus();
    restoreOverflowFocus.current = false;
  });
  useLayoutEffect(() => {
    if (open && !shown) setOpen(undefined);
  }, [open, shown]);
  useLayoutEffect(() => {
    if (shown) (firstRow.current ?? popover.current)?.focus();
  }, [shown, personId, identityOnly]);
  useEffect(() => {
    const element = root.current;
    if (!shown || !element) return;
    const press = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !element.contains(event.target))
        setOpen(undefined);
    };
    const document = element.ownerDocument;
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, [shown]);

  const close = () => {
    setOpen(undefined);
    if (shown) controls.current.get(shown.control)?.focus();
  };
  const choose = (pick: (id: string) => void, id: string) => {
    close();
    pick(id);
  };
  const menuOf = (control: string) => {
    if (shown?.control !== control || !people) return undefined;
    return person ? (
      <AvatarMenu
        firstRowRef={firstRow}
        onClose={close}
        onFollow={() => choose(onFollow, person.id)}
        onGoTo={() => choose(onGoTo, person.id)}
        person={person}
        popoverRef={popover}
      />
    ) : (
      <PeopleMenu
        firstRowRef={firstRow}
        onClose={close}
        onPerson={(id) => setOpen({ control, person: id })}
        people={people}
      />
    );
  };
  return {
    control: (key: string) => (button: HTMLButtonElement | null) => {
      if (!button) return;
      controls.current.set(key, button);
      return () => {
        controls.current.delete(key);
      };
    },
    popupOf: (control: string) => {
      const target =
        shown?.control === control
          ? person
          : personFor(control, menuPeople.get(control));
      return target && target.place === undefined ? "dialog" : "menu";
    },
    menuOf,
    overflowRef,
    root,
    shown: shown?.control,
    toggle: (control: string) =>
      setOpen(shown?.control === control ? undefined : { control }),
  };
}
