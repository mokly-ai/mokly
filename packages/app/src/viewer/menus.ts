import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { asApiError, unexpectedError } from "../api/errors";
import { useCompact } from "../layout/viewport";
import { useSession } from "../session/context";
import { keepSignOutFailure } from "../session/sign-out-failure";
import type { SurfaceId } from "../settings/panes";

import type { AccountActions } from "./account-menu";
import { inFrame } from "./focus";
import type { MenuChoice } from "./presence-menu";

/**
 * The open menu of the bar: the account menu, More, the status of the cloud
 * machine, or a menu of the people, with the control that opened it.
 */
export type BarMenu =
  | { kind: "account" }
  | { kind: "more" }
  | { kind: "cloud" }
  | { kind: "people"; choice: MenuChoice };

/** The menu of the people that the reader chose, and the way to change it. */
export interface PeopleMenu {
  choice: MenuChoice | undefined;
  /** Open a menu of the people, or close the one that is open. */
  choose: (choice: MenuChoice | undefined) => void;
}

/** The menu after a request to close `kind`: closed if `kind` is open. */
function closing(menu: BarMenu | undefined, kind: BarMenu["kind"]) {
  return menu?.kind === kind ? undefined : menu;
}

/**
 * The bar's menus: More on the compact bar, the account menu under the full
 * bar's avatar, the status under its cloud, and the menus of the people. One of them is open at most, so
 * opening one closes the one that was open. Their state lives above both the
 * fallback and the package slot trees, so an open menu survives the handoff
 * between them instead of opening on a node that is discarded a frame later.
 * A change of composition closes the open menu, whose trigger the bar moves
 * or no longer draws, and so does an overlay that the address names, also
 * one that Back or Forward opens. On a touch viewport More opens as a sheet
 * over the viewer, as a panel does, so it is a `sheet` while no overlay owns
 * the screen.
 */
export function useViewerMenus(compactBar: boolean, overlaid: boolean) {
  const [menu, setMenu] = useState<BarMenu>();
  const touch = useCompact();
  useEffect(() => setMenu(undefined), [compactBar]);
  useEffect(() => {
    if (overlaid) setMenu(undefined);
  }, [overlaid]);
  const closeMenus = useCallback(() => setMenu(undefined), []);
  // A press in a preview frame reaches no listener of this document, but the
  // frame takes the focus, so the window loses it.
  useEffect(() => {
    const left = () => {
      if (inFrame()) closeMenus();
    };
    window.addEventListener("blur", left);
    return () => window.removeEventListener("blur", left);
  }, [closeMenus]);
  const onMoreOpen = useCallback((open: boolean) => {
    setMenu((current) => (open ? { kind: "more" } : closing(current, "more")));
  }, []);
  const onAccountOpen = useCallback((open: boolean) => {
    setMenu((current) =>
      open ? { kind: "account" } : closing(current, "account"),
    );
  }, []);
  const onCloudOpen = useCallback((open: boolean) => {
    setMenu((current) =>
      open ? { kind: "cloud" } : closing(current, "cloud"),
    );
  }, []);
  const choose = useCallback((choice: MenuChoice | undefined) => {
    setMenu((current) =>
      choice ? { kind: "people", choice } : closing(current, "people"),
    );
  }, []);
  const choice = menu?.kind === "people" ? menu.choice : undefined;
  const people = useMemo(() => ({ choice, choose }), [choice, choose]);
  const moreOpen = menu?.kind === "more";
  return {
    closeMenus,
    sheet: moreOpen && touch && !overlaid,
    people,
    /** Whether each menu is open, and the way to open or close it. */
    slots: {
      menuOpen: menu !== undefined,
      moreOpen,
      accountOpen: menu?.kind === "account",
      cloudOpen: menu?.kind === "cloud",
      onMoreOpen,
      onAccountOpen,
      onCloudOpen,
    },
  };
}

/**
 * Sign out from a menu, which has closed: end the session, and where that
 * fails, keep the failure for the Account pane and call `onFailure`, which
 * opens that pane, so the reader sees why and can try again. A press while a
 * sign-out is in flight sends nothing, and a failure that arrives after the
 * viewer has gone opens nothing.
 */
function useMenuSignOut(onFailure: () => void): () => void {
  const { signOut } = useSession();
  const failed = useRef(onFailure);
  failed.current = onFailure;
  const pending = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return useCallback(() => {
    if (pending.current) return;
    pending.current = true;
    signOut()
      .catch((caught: unknown) => {
        if (!mounted.current) return;
        keepSignOutFailure(asApiError(caught) ?? unexpectedError());
        failed.current();
      })
      .finally(() => {
        pending.current = false;
      });
  }, [signOut]);
}

/**
 * What the account rows' items do, in the account menu and in More. Each one
 * closes the menu first. Settings opens the settings dialog on its index, and
 * a failed sign-out opens it on the Account pane, which shows the failure.
 * `openSettings` opens the dialog under the account's name, so the dialog
 * returns focus to the avatar, or to More while the compact bar groups the
 * account rows.
 */
export function useAccountActions(
  closeMenus: () => void,
  openSettings: (pane: SurfaceId) => void,
): Omit<AccountActions, "onSignIn"> {
  const signOut = useMenuSignOut(() => openSettings("account"));
  return {
    onSettings: () => openSettings("sections"),
    onSignOut: () => {
      closeMenus();
      signOut();
    },
    onLeave: closeMenus,
  };
}
