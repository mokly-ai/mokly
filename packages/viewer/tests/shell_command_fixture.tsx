import type { TestContext } from "node:test";

import { fireEvent, render } from "@testing-library/react";
import type { Dispatch, ReactNode, SetStateAction } from "react";

import { catalogueNavSections } from "../src/shell/nav_model.js";
import { ShellRootProvider, useShellRoot } from "../src/shell/root_context.js";
import { useShellKeyDown } from "../src/shell/shell_key_bindings.js";
import { shellStore } from "../src/shell/store_actions.js";
import {
  ShellStoreBoundary,
  useShellStore,
  type ShellStore,
} from "../src/shell/store_context.js";
import { createInitialShellState } from "../src/shell/store_initial.js";
import type { ShellState } from "../src/shell/store_state.js";

import { registerDom } from "./canvas_frame_fixture.js";
import { catalogue, context } from "./shell_state_fixture.js";

export const initial = createInitialShellState(
  catalogue,
  context,
  { view: { kind: "home" } },
  undefined,
);

export function commandStore(
  overrides: Partial<ShellStore> = {},
  setState: Dispatch<SetStateAction<ShellState>> = () => {},
): ShellStore {
  const state = overrides.state ?? initial;
  const navigation = {
    navigateFrame() {},
    navigateLink() {},
    linkRoute: () => undefined,
    onShellClick() {},
    openFrame() {},
    openExternal() {},
  };
  return {
    ...shellStore({
      catalogue,
      context,
      embedded: false,
      interactive: true,
      navigation,
      propose() {},
      sections: catalogueNavSections(catalogue),
      setState,
      state,
      stateRef: { current: state },
    }),
    ...overrides,
  };
}

function ShellRoot({ children }: { children: ReactNode }) {
  const root = useShellRoot()!;
  useShellKeyDown(root.elements.root, useShellStore());
  return <div ref={root.ref}>{children}</div>;
}

/** Render actual command owners with a standalone document key listener. */
export function commandView(t: TestContext) {
  let unmount: () => void = () => {};
  t.after(() => unmount());
  registerDom(t);
  const shell = (children: ReactNode, store: ShellStore) => (
    <ShellStoreBoundary value={store}>
      <ShellRootProvider>
        <ShellRoot>{children}</ShellRoot>
      </ShellRootProvider>
    </ShellStoreBoundary>
  );
  const view = render(shell(null, commandStore()));
  unmount = view.unmount;
  return (children: ReactNode, store = commandStore()) =>
    view.rerender(shell(children, store));
}

/** Press a key and say if the shell took it. */
export function press(
  key: string,
  options: KeyboardEventInit = {},
  target: Node = document.body,
): boolean {
  return !fireEvent.keyDown(target, { key, ...options });
}
