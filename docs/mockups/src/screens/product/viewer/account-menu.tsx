import { useDropdownSurfaceStyles } from "@firna/ui/dropdown";
import { PopoverSurface } from "@firna/ui/popover";
import type { ReactNode } from "react";
import { View } from "react-native";
import type { ViewStyle } from "react-native";

import type { ColorScheme } from "@mokly/mokly";

import { Segmented } from "../../../entries/forms/segmented.mockup";
import { paletteTabPaths } from "../../../fixtures/command-palette";
import { sample } from "../../../fixtures/product";
import { site } from "../../../fixtures/site";
import { Icon } from "../icons";

import { ReaderAvatar, signInPath } from "./account-trigger";
import { ShareGlyph } from "./glyphs";
import { Menu } from "./menu-rows";
import type { DrawnRow } from "./menu-rows";

/**
 * The open account menu and the open More menu. The live menus portal from
 * effects and draw nothing in static markup, so these drawings compose the
 * same public parts: Firna's popover surface in Firna's surface chrome on a
 * pointer viewport, and the rows inside the registered panel's bottom sheet
 * on a touch one. Firna's menu rows take no address, so the cloud draws each
 * menu's list itself: one menu per group of rows, each row a menu item.
 * Docs and Changelog are links to the site, as the application draws them;
 * every other row leads to the drawing of what it opens, so a press in the
 * catalogue goes where the row goes in the product. `menu-rows.tsx` draws
 * each menu's list and its rows.
 */

/**
 * Where a popover opens in its layer: its end edge on the trigger's, at the
 * menu's width.
 */
const placement: ViewStyle = { top: 0, right: 0, width: 260 };

/** Who is signed in: the avatar, the name and the address. */
function Identity() {
  return (
    <div className="fo-canvas-menu-identity">
      <ReaderAvatar initials={sample.viewer.initials} large />
      <span className="fo-canvas-menu-who">
        <span className="fo-canvas-menu-name">{sample.viewer.name}</span>
        <span className="fo-canvas-menu-email">{sample.viewer.email}</span>
      </span>
    </div>
  );
}

/**
 * The Theme choice, Light or Dark, with the document's own scheme selected:
 * a static picture of the choice that the device keeps.
 */
function ThemeChoice({
  scheme,
  instance,
}: {
  scheme: ColorScheme;
  instance: string;
}) {
  return (
    <div className="fo-canvas-menu-theme">
      <span className="fo-canvas-menu-label">Theme</span>
      <span className="fo-canvas-menu-choice">
        <Segmented
          moklyInstance={instance + "-theme"}
          label="Theme"
          value={scheme}
          options={[
            { label: "Light", value: "light" },
            { label: "Dark", value: "dark" },
          ]}
        />
      </span>
    </div>
  );
}

/**
 * The account menu's items. Docs and Changelog open the site, so each carries
 * the external glyph in place of a glyph of its own, and Settings stays the
 * first item.
 */
const accountItems: readonly DrawnRow[] = [
  {
    id: "settings",
    label: "Settings",
    glyph: <Icon name="settings" />,
    to: "app/settings/sections",
  },
  {
    id: "docs",
    label: "Docs",
    glyph: <Icon name="external" />,
    href: site.docs,
  },
  {
    id: "changelog",
    label: "Changelog",
    glyph: <Icon name="external" />,
    href: site.changelog,
  },
  {
    id: "sign-out",
    label: "Sign out",
    glyph: <Icon name="signOut" />,
    to: signInPath,
  },
];

/**
 * More's account items for a reader who is not signed in: Sign in in place of
 * Settings and Sign out.
 */
const signedOutItems: readonly DrawnRow[] = [
  {
    id: "sign-in",
    label: "Sign in",
    glyph: <Icon name="account" />,
    to: signInPath,
  },
  ...accountItems.filter((item) => item.href !== undefined),
];

/**
 * The account rows that end both menus: who is signed in and the Theme
 * choice, then the menu's own items, Settings, Docs, Changelog and Sign out.
 * A reader who is not signed in gets the Theme choice, Sign in, Docs and
 * Changelog.
 */
function AccountRows({
  scheme,
  instance,
  marked,
  signedIn = true,
}: {
  scheme: ColorScheme;
  instance: string;
  marked: boolean;
  signedIn?: boolean;
}) {
  return (
    <>
      <div className="fo-canvas-menu-head">
        {signedIn && <Identity />}
        <ThemeChoice scheme={scheme} instance={instance} />
      </div>
      <Menu
        label="Account"
        rows={signedIn ? accountItems : signedOutItems}
        marked={marked ? "settings" : undefined}
      />
    </>
  );
}

/** More's row of the project, which opens the projects. */
const projectRow: DrawnRow = {
  id: "project",
  label: sample.workspace + " / " + sample.project,
  glyph: <Icon name="project" />,
  to: "app/viewer/menus/projects",
};

/** More's rows of the bar's two actions, History and Share. */
const actionRows: readonly DrawnRow[] = [
  {
    id: "history",
    label: "History",
    glyph: <Icon name="history" />,
    to: paletteTabPaths.history,
  },
  {
    id: "share",
    label: "Share",
    glyph: <ShareGlyph />,
    to: "app/viewer/menus/share",
  },
];

/**
 * More's own rows, above the account rows: the project, History and Share.
 * The package keeps its search in the catalogue, so More carries no Search.
 * A reader who is not signed in has no projects to open, so More starts with
 * History, and no drawing shows what History and Share open for that reader.
 */
function MoreRows({
  marked,
  signedIn,
}: {
  marked: boolean;
  signedIn: boolean;
}) {
  const rows = signedIn
    ? [projectRow, ...actionRows]
    : actionRows.map(({ id, label, glyph }) => ({ id, label, glyph }));
  return (
    <Menu label="More" marked={marked ? rows[0]?.id : undefined} rows={rows} />
  );
}

/** A popover in the package's surface chrome, named by its trigger's menu. */
export function Popover({
  label,
  place = placement,
  children,
}: {
  label: string;
  /** Where the popover opens in its layer, and its width. */
  place?: ViewStyle;
  children: ReactNode;
}) {
  const chrome = useDropdownSurfaceStyles();
  return (
    <View style={[chrome.surface, place]}>
      <PopoverSurface label={label}>
        <div className="fo-canvas-menu-body">{children}</div>
      </PopoverSurface>
    </View>
  );
}

/** The account menu, open under the full bar's avatar. */
export function AccountMenu({ scheme }: { scheme: ColorScheme }) {
  return (
    <Popover label="Account">
      <AccountRows scheme={scheme} instance="account-menu" marked />
    </Popover>
  );
}

/** What More starts with, over a hairline, or nothing. */
function Lead({ children }: { children: ReactNode }) {
  if (children === undefined) return null;
  return (
    <>
      {children}
      <span className="fo-canvas-menu-rule" />
    </>
  );
}

/** More, open under its trigger in a narrow desktop window's compact bar. */
export function MorePopover({
  scheme,
  signedIn = true,
  lead,
}: {
  scheme: ColorScheme;
  signedIn?: boolean;
  /** What More starts with, such as the status of the cloud machine. */
  lead?: ReactNode;
}) {
  return (
    <Popover label="More">
      <Lead>{lead}</Lead>
      <MoreRows marked signedIn={signedIn} />
      <span className="fo-canvas-menu-rule" />
      <AccountRows
        scheme={scheme}
        instance="more-menu"
        marked={false}
        signedIn={signedIn}
      />
    </Popover>
  );
}

/**
 * More's rows in the phone's bottom sheet, where each row is a 44px touch
 * target.
 */
export function MoreSheetRows({
  scheme,
  signedIn = true,
  lead,
}: {
  scheme: ColorScheme;
  signedIn?: boolean;
  /** What More starts with, such as the status of the cloud machine. */
  lead?: ReactNode;
}) {
  return (
    <div className="fo-canvas-menu-body fo-canvas-menu-sheet">
      <Lead>{lead}</Lead>
      <MoreRows marked={false} signedIn={signedIn} />
      <span className="fo-canvas-menu-rule" />
      <AccountRows
        scheme={scheme}
        instance="more-sheet"
        marked={false}
        signedIn={signedIn}
      />
    </div>
  );
}
