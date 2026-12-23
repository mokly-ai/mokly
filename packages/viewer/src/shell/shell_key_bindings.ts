import { useCallback, useEffect, useLayoutEffect } from "react";
import type { RefObject } from "react";

import { frameKeyStroke, type CanvasInputEvent } from "@mokly/frame/internal";
import type { CanvasStageHandle } from "@mokly/ui/canvas-stage";
import { hideKeyTooltips } from "@mokly/ui/key-tooltip";

import { readerActivation } from "./reader_activation.js";
import { useShellRoot, type ShellElements } from "./root_context.js";
import { DEFAULT_SHELL_FRAME_KEYS } from "./shell_frame_keys.js";
import {
  routeFrameKey,
  routeShellKeyDown,
  type ShellKeyDownActions,
} from "./shell_keys.js";
import { useLatestShellStore, type ShellStore } from "./store_context.js";

/** Actions that the shell's controls and regions supply. */
export interface ShellKeyBindings extends Omit<ShellKeyDownActions, "escape"> {
  escapeCanvas?(): void;
  endHighlight?(target: EventTarget | null): boolean;
  endPick?(): boolean;
}

/** Register an action for the lifetime of the shell component that owns it. */
export function useShellKeyAction<Action extends keyof ShellKeyBindings>(
  name: Action,
  action: ShellKeyBindings[Action],
): void {
  const actions = useShellRoot()?.elements.keyActions;
  useLayoutEffect(() => {
    if (!actions || !action) return;
    actions[name] = action;
    return () => {
      if (actions[name] === action) delete actions[name];
    };
  }, [action, actions, name]);
}

/**
 * An overlay or inspection takes Escape before the canvas selection does.
 * Each Escape also hides the shown key tooltip, also one that a canvas frame
 * forwards, which the shell's document does not hear.
 */
export function escapeShell(
  elements: ShellElements | undefined,
  target: EventTarget | null,
  store?: ShellStore,
): boolean {
  const document = elements?.root.current?.ownerDocument;
  if (document) hideKeyTooltips(document);
  const actions = elements?.keyActions;
  if (actions?.endHighlight?.(target)) return true;
  if (store) {
    if (
      target instanceof Node &&
      elements?.root.current?.contains(target) &&
      actions?.endPick?.()
    )
      return true;
    if (store.state.tagPickerOpen) {
      store.setTagPicker(false);
      elements?.tagToggle.current?.focus();
      return true;
    }
  }
  if (!(target instanceof Element && target.closest("[data-mokly-search-row]")))
    actions?.escapeCanvas?.();
  return false;
}

/** Bind a standalone document or give the embedded root its keydown handler. */
export function useShellKeyDown(
  root: RefObject<HTMLElement | null>,
  store: ShellStore,
): (event: KeyboardEvent) => void {
  const elements = useShellRoot()?.elements;
  const latest = useLatestShellStore(store);
  const {
    interactive,
    context: { embedded },
  } = store;
  const keydown = useCallback(
    (event: KeyboardEvent) => {
      const current = latest.current;
      if (!current.interactive) return;
      // The open key sheet takes every key.
      if (elements?.keyState.sheetOpen) return;
      routeShellKeyDown(
        event,
        {
          ...elements?.keyActions,
          escape: () => escapeShell(elements, event.target, current),
        },
        elements?.keyState.singleKeys,
        elements?.keyState.commands,
      );
    },
    [elements, latest],
  );

  useEffect(() => {
    const document = root.current?.ownerDocument;
    if (!document || embedded || !interactive) return;
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [embedded, interactive, keydown, root]);
  return keydown;
}

/**
 * Frames already handled their keydown and keep their own canvas handle. A
 * script in a frame can send the event without a keydown, so a host key also
 * needs a recent reader action.
 */
export function routeCanvasFrameKey(
  event: Extract<CanvasInputEvent, { type: "canvas-key" }>,
  elements: ShellElements | undefined,
  target: HTMLElement | null,
  handle: CanvasStageHandle | null | undefined,
  store?: ShellStore,
): void {
  const state = elements?.keyState;
  if (state?.sheetOpen || store?.interactive === false) return;
  const actions: ShellKeyDownActions = {
    ...elements?.keyActions,
    escape: () =>
      escapeShell(elements, target, "code" in event ? store : undefined),
    zoom: (command) => {
      if (!handle) return false;
      handle.run(command);
      return true;
    },
  };
  if (!("code" in event)) {
    routeFrameKey(event.key, actions, state?.singleKeys);
    return;
  }
  routeShellKeyDown(
    {
      ...frameKeyStroke(event),
      target,
      composedPath: () => [],
      defaultPrevented: false,
      isComposing: false,
      preventDefault: () => {},
      repeat: event.repeat,
    },
    actions,
    state?.singleKeys,
    readerActivation()
      ? state?.commands
      : state?.commands.filter(({ place }) => place !== "host"),
    state?.frameKeys ?? DEFAULT_SHELL_FRAME_KEYS,
  );
}
