import {
  Copy,
  FileText,
  GitCompare,
  Link,
  MessageSquareText,
  Moon,
  Plus,
  Sun,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { feedbackCopy, feedbackPath } from "../../../fixtures/feedback";
import { site } from "../../../fixtures/site";
import { newThreadPath, threadCopy } from "../../../fixtures/threads";
import { viewerCatalogue } from "../../../fixtures/viewer-catalogue";
import { Icon, iconSize, iconStroke } from "../icons";
import type { IconName } from "../icons";

import type { PanelRow } from "./panel-rows";

/**
 * The rows of the command palette that no panel lists today: the screens of
 * the catalogue and the viewer's actions.
 */

/** A glyph that the product's icon set has no name for. */
function Glyph({ shape: Shape }: { shape: LucideIcon }) {
  return (
    <Shape
      size={iconSize.row}
      strokeWidth={iconStroke}
      color="currentColor"
      aria-hidden
    />
  );
}

/**
 * The screens of the open publication's catalogue, in catalogue order. A row
 * says the kind of its entry and whether it changed. The screen the reader is
 * on says Current and leads nowhere. Every other row opens its screen.
 */
export function screenRows(active?: string): PanelRow[] {
  return viewerCatalogue.screens.map((screen) => {
    const current = screen.path === viewerCatalogue.current;
    return {
      id: "screen-" + screen.path,
      title: screen.title,
      detail: screen.changed ? "Screen · Changed" : "Screen",
      glyph: <Glyph shape={FileText} />,
      active: screen.path === active,
      ...(current
        ? { current: true, mark: "Current" }
        : { to: "app/viewer/branch" }),
    };
  });
}

/** One action of the palette: its glyph, its label and what it opens. */
export interface PaletteAction {
  id: string;
  label: string;
  glyph: IconName | LucideIcon;
  to?: string;
  href?: string;
}

/**
 * The actions of the viewer, in groups. Each one does what the same control
 * of the viewer does, and shows only where the viewer offers that control.
 * Copy link and Show changes act in place and open no other drawing.
 */
export function paletteActions(
  scheme: "light" | "dark",
): readonly { label: string; actions: readonly PaletteAction[] }[] {
  const theme: PaletteAction =
    scheme === "dark"
      ? { id: "theme", label: "Switch to light theme", glyph: Sun }
      : { id: "theme", label: "Switch to dark theme", glyph: Moon };
  return [
    {
      label: "This branch",
      actions: [
        {
          id: "new-thread",
          label: threadCopy.add,
          glyph: Plus,
          to: newThreadPath,
        },
        {
          id: "share",
          label: "Share",
          glyph: Link,
          to: "app/viewer/menus/share",
        },
        { id: "copy-link", label: "Copy link", glyph: Copy },
        { id: "changes", label: "Show changes only", glyph: GitCompare },
      ],
    },
    {
      label: "Project",
      actions: [
        {
          id: "switch-project",
          label: "Switch project",
          glyph: "project",
          to: "app/viewer/menus/projects",
        },
        {
          id: "settings",
          label: "Settings",
          glyph: "settings",
          to: "app/settings/sections",
        },
      ],
    },
    {
      label: "Account",
      actions: [
        theme,
        { id: "docs", label: "Docs", glyph: "external", href: site.docs },
        {
          id: "changelog",
          label: "Changelog",
          glyph: "external",
          href: site.changelog,
        },
        {
          id: "feedback",
          label: feedbackCopy.title,
          glyph: MessageSquareText,
          to: feedbackPath,
        },
        {
          id: "sign-out",
          label: "Sign out",
          glyph: "signOut",
          to: "app/account/sign-in",
        },
      ],
    },
  ];
}

/** An action's row: its glyph and its label, as a link or a plain row. */
export function actionRow(action: PaletteAction, active = false): PanelRow {
  return {
    id: "action-" + action.id,
    title: action.label,
    glyph:
      typeof action.glyph === "string" ? (
        <Icon name={action.glyph} />
      ) : (
        <Glyph shape={action.glyph} />
      ),
    active,
    ...(action.to === undefined ? {} : { to: action.to }),
    ...(action.href === undefined ? {} : { href: action.href }),
  };
}
