/**
 * The owner of a workspace's entry state. Between two screens the workspace
 * and each frame cell stay mounted, so the old `<iframe>` does not move. The
 * handoff to the new page's `<iframe>` is in `frame_elements.ts`. The state that belongs to one
 * entry, such as the canvas selection or the measured sizes, resets when the
 * owner changes, in the render of the switch, as a remount reset it. The
 * owner is the entry's path, and a component variant's parent path, as
 * `workspaceKey` gives it.
 */

import {
  createContext,
  useContext,
  useMemo,
  useReducer,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";

/** The owner of the routed workspace's entry state, for the stage below it. */
export const EntryOwnerContext = createContext<string | undefined>(undefined);

/** The owner of the entry state above, if a workspace holds the stage. */
export function useEntryOwner(): string | undefined {
  return useContext(EntryOwnerContext);
}

function initialValue<T>(initial: T | (() => T)): T {
  return typeof initial === "function" ? (initial as () => T)() : initial;
}

/**
 * State of one owner: it starts again from `initial` in the render in which
 * `owner` changes, so no commit shows the old owner's value. The setter keeps
 * its identity while the owner stays. A setter of an earlier owner changes
 * nothing, so late work of the old entry never reaches the new entry.
 */
export function useOwnedState<T>(
  owner: string | undefined,
  initial: T | (() => T),
): [T, Dispatch<SetStateAction<T>>] {
  const [held, setHeld] = useState(() => ({
    owner,
    value: initialValue(initial),
  }));
  const set = useMemo(
    () =>
      (next: SetStateAction<T>): void =>
        setHeld((current) =>
          current.owner !== owner
            ? current
            : {
                owner,
                value:
                  typeof next === "function"
                    ? (next as (value: T) => T)(current.value)
                    : next,
              },
        ),
    [owner],
  );
  if (held.owner === owner) return [held.value, set];
  const value = initialValue(initial);
  setHeld({ owner, value });
  return [value, set];
}

/**
 * A reducer of one owner: its state starts again from `initial` in the
 * render in which `owner` changes. The dispatch keeps its identity while the
 * owner stays, and a dispatch of an earlier owner changes nothing.
 */
export function useOwnedReducer<State, Action>(
  owner: string | undefined,
  reducer: (state: State, action: Action) => State,
  initial: () => State,
): [State, Dispatch<Action>] {
  const [held, dispatch] = useReducer(
    (
      current: { owner: string | undefined; state: State },
      change:
        | { action: Action; kind: "action"; owner: string | undefined }
        | { kind: "reset"; owner: string | undefined; state: State },
    ) =>
      change.kind === "reset"
        ? { owner: change.owner, state: change.state }
        : change.owner !== current.owner
          ? current
          : {
              owner: current.owner,
              state: reducer(current.state, change.action),
            },
    undefined,
    () => ({ owner, state: initial() }),
  );
  const send = useMemo(
    () =>
      (action: Action): void =>
        dispatch({ action, kind: "action", owner }),
    [owner],
  );
  if (held.owner === owner) return [held.state, send];
  const state = initial();
  dispatch({ kind: "reset", owner, state });
  return [state, send];
}

/**
 * Run `reset` in the render in which `owner` changes, such as to drop the
 * values that a ref keeps for the old owner.
 */
export function useOwnerChange(
  owner: string | undefined,
  reset: () => void,
): void {
  const [seen, setSeen] = useState(owner);
  if (seen === owner) return;
  setSeen(owner);
  reset();
}
