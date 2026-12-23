import type { RefObject } from "react";

import { Action } from "../components/action";
import { Choice } from "../components/controls";
import { Icon } from "../components/icons";
import { site } from "../config";
import { parseThemeChoice } from "../theme/choice";
import { useThemeChoice } from "../theme/scheme";

import { AccountTrigger, ReaderAvatar } from "./account-trigger";
import { Slot } from "./chrome";
import { MenuBody, MenuList } from "./menu-list";
import type { MenuItem } from "./menu-list";
import { MenuPopover, popoverBody } from "./menu-popover";

/** Who is signed in, as the account rows name them. */
export interface AccountReader {
  /** The reader's display name, or their address when they have set none. */
  name: string;
  /** The address beneath a display name. A reader named by it shows it once. */
  address?: string;
}

/** What the account rows' items do, in the account menu and in More. */
export interface AccountActions {
  /** Close the menu, then open the settings dialog on its index. */
  onSettings: () => void;
  /** Close the menu, then end the session. */
  onSignOut: () => void;
  /** Close the menu, then open sign in, which returns to this address. */
  onSignIn: () => void;
  /** Close the menu, as following one of its links to the site does. */
  onLeave: () => void;
}

/** The items that leave for the site, which every reader has. */
function siteItems(actions: AccountActions): MenuItem[] {
  return [
    {
      kind: "link",
      id: "docs",
      label: "Docs",
      href: site.docs,
      onFollow: actions.onLeave,
    },
    {
      kind: "link",
      id: "changelog",
      label: "Changelog",
      href: site.changelog,
      onFollow: actions.onLeave,
    },
  ];
}

/**
 * The account's items, in their order: Settings first and Sign out last, so a
 * menu opened from the keyboard starts on the account's own action, with Docs
 * and Changelog, which leave for the site, between them.
 */
export function accountItems(actions: AccountActions): MenuItem[] {
  return [
    {
      kind: "action",
      id: "settings",
      label: "Settings",
      glyph: <Icon name="settings" />,
      onSelect: actions.onSettings,
    },
    ...siteItems(actions),
    {
      kind: "action",
      id: "sign-out",
      label: "Sign out",
      glyph: <Icon name="signOut" />,
      onSelect: actions.onSignOut,
    },
  ];
}

/** More's account items for a reader who is not signed in: Sign in first. */
export function signedOutItems(actions: AccountActions): MenuItem[] {
  return [
    {
      kind: "action",
      id: "sign-in",
      label: "Sign in",
      glyph: <Icon name="account" />,
      onSelect: actions.onSignIn,
    },
    ...siteItems(actions),
  ];
}

/** Who is signed in: the avatar, the name and, beneath it, the address. */
function Identity({ reader }: { reader: AccountReader }) {
  return (
    <div className="fo-canvas-menu-identity">
      <ReaderAvatar name={reader.name} large />
      <span className="fo-canvas-menu-who">
        <span className="fo-canvas-menu-name">{reader.name}</span>
        {reader.address !== undefined && (
          <span className="fo-canvas-menu-email">{reader.address}</span>
        )}
      </span>
    </div>
  );
}

/**
 * The Theme choice. It shows the scheme the application is drawn in, and a
 * choice applies at once and leaves the menu open, so the reader sees the
 * result and can change it back.
 */
function ThemeChoice() {
  const theme = useThemeChoice();
  return (
    <div className="fo-canvas-menu-theme">
      <span className="fo-canvas-menu-label">Theme</span>
      <span className="fo-canvas-menu-choice">
        <Choice
          label="Theme"
          value={theme.scheme}
          options={[
            { label: "Light", value: "light" },
            { label: "Dark", value: "dark" },
          ]}
          onChange={(next) => {
            const scheme = parseThemeChoice(next);
            if (scheme) theme.choose(scheme);
          }}
        />
      </span>
    </div>
  );
}

/**
 * The account rows that end the account menu and More: who is signed in and
 * the Theme choice, then the account's items. Without a `reader`, for one who
 * is not signed in, they are the Theme choice, Sign in and the site's items.
 */
export function AccountRows({
  reader,
  actions,
}: {
  reader?: AccountReader;
  actions: AccountActions;
}) {
  return (
    <>
      <div className="fo-canvas-menu-head">
        {reader && <Identity reader={reader} />}
        <ThemeChoice />
      </div>
      <MenuList
        label="Account"
        items={reader ? accountItems(actions) : signedOutItems(actions)}
      />
    </>
  );
}

/**
 * The full bar's account control and the account menu it opens. The menu
 * opens on Settings; Escape and a press outside close it and return focus to
 * the avatar, unless another menu of the bar opened in its place.
 */
export function AccountMenu({
  reader,
  open,
  another,
  onOpenChange,
  actions,
  slotRef,
}: {
  reader: AccountReader;
  open: boolean;
  /** Whether another menu of the bar is open in this one's place. */
  another: boolean;
  onOpenChange: (open: boolean) => void;
  actions: AccountActions;
  slotRef: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <Slot name="account" slotRef={slotRef} className="fo-top-fixed">
      <MenuPopover
        label="Account"
        open={open}
        another={another}
        onOpenChange={onOpenChange}
        trigger={(control) => (
          <AccountTrigger
            name={reader.name}
            open={open}
            onPress={() => onOpenChange(!open)}
            testID="viewer-account"
            buttonRef={control}
          />
        )}
      >
        {({ placement, firstRef }) => (
          <MenuBody
            first="settings"
            firstRef={firstRef}
            className="fo-canvas-menu-body"
            style={popoverBody(placement)}
          >
            <AccountRows reader={reader} actions={actions} />
          </MenuBody>
        )}
      </MenuPopover>
    </Slot>
  );
}

/**
 * The account control while the route reads the project: the reader's
 * avatar, named, on a disabled Button that opens nothing yet.
 */
export function AccountMenuWait({ reader }: { reader: AccountReader }) {
  return (
    <Slot name="account" className="fo-top-fixed">
      <AccountTrigger name={reader.name} waiting />
    </Slot>
  );
}

/**
 * Sign in, in the avatar's place on the full bar, for a reader who is not
 * signed in. Without `onSignIn`, while the route reads the project, it waits
 * there, disabled.
 */
export function SignInControl({
  onSignIn,
  slotRef,
}: {
  onSignIn?: () => void;
  slotRef?: RefObject<HTMLSpanElement | null>;
}) {
  return (
    <Slot name="account" slotRef={slotRef} className="fo-top-fixed">
      <Action
        label="Sign in"
        tone="secondary"
        size="sm"
        singleLine
        disabled={onSignIn === undefined}
        onPress={onSignIn}
        testID={onSignIn && "viewer-sign-in"}
      />
    </Slot>
  );
}
