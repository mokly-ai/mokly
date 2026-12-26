/** Input rules shared by standalone and embedded shell roots. */

import { useEffect, useRef } from "react";
import type { RefObject } from "react";

import { useShellRoot, type ShellElements } from "./root_context.js";
import { useShellKeyDown } from "./shell_key_bindings.js";
import { useStandbyIntent } from "./standby_intent.js";
import type { ShellStore } from "./store_context.js";

/** Dismiss the tag picker on any outside click, including outside an embedded root. */
function dismissOverlays(
  target: Element,
  elements: ShellElements,
  store: ShellStore,
): void {
  if (elements.inTagPicker(target) || !store.state.tagPickerOpen) return;
  const panel = elements.tagPicker.current;
  const heldFocus = panel?.contains(panel.ownerDocument.activeElement);
  store.setTagPicker(false);
  if (heldFocus) elements.tagToggle.current?.focus();
}

/**
 * Observe outside clicks in either delivery, bind standalone native input,
 * and start a standby at each intent on a link.
 */
export function useShellBindings(
  root: RefObject<HTMLElement | null>,
  store: ShellStore,
): (event: KeyboardEvent) => void {
  const elements = useShellRoot()?.elements;
  const keydown = useShellKeyDown(root, store);
  useStandbyIntent(root, store);
  const latest = useRef(store);
  latest.current = store;
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const doc = element.ownerDocument;
    const click = (event: MouseEvent) => {
      const current = latest.current;
      if (!current.interactive || !(event.target instanceof Element)) return;
      if (elements) dismissOverlays(event.target, elements, current);
      if (!current.context.embedded) current.onShellClick(event);
    };
    doc.addEventListener("click", click);
    return () => doc.removeEventListener("click", click);
  }, [elements, root]);
  return keydown;
}
