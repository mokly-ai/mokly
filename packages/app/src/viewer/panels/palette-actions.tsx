import { Copy, GitCompare, Moon, Sun } from "lucide-react-native";
import type { ReactNode } from "react";

import { AgentIcon } from "../../components/agent-icons";
import { Icon } from "../../components/icons";
import { StateMessage } from "../../components/page-parts";
import { site } from "../../config";
import { Glyph, ShareGlyph } from "../glyphs";
import type { ViewerScheme, ViewerView } from "../host";
import { threadCopy } from "../threads/copy";

import { feedbackCopy } from "./feedback-copy";
import { paletteNoMatch } from "./palette-tabs";
import type { PanelRow } from "./panel-rows";
import { matching } from "./ref-rows";
import { SearchList } from "./search-list";
import type { ListField, ListGroup } from "./search-list";

/**
 * What the viewer offers that the palette's actions do. An action whose
 * control the viewer does not offer here is absent, so its row does not show.
 */
export interface PaletteActionInput {
  /** The + of the Threads panel, for a reader who can make a thread. */
  newThread?: () => void;
  /** Share, while there is a publication to share. */
  share?: () => void;
  /**
   * Copy the link that Share's Copy link copies, and answer whether the
   * browser took it. Absent where Share is not offered.
   */
  copyLink?: () => Promise<boolean>;
  view: ViewerView;
  /** Whether this publication has a comparison, which Changes lists. */
  comparable: boolean;
  onView: (view: ViewerView) => void;
  /** The projects, for a reader who is signed in. */
  projects?: () => void;
  /** Settings, for a reader who is signed in. */
  settings?: () => void;
  scheme: ViewerScheme;
  onTheme: (scheme: ViewerScheme) => void;
  /** Send feedback, for a reader who is signed in. */
  feedback?: () => void;
  /** Sign out, for a reader who is signed in. */
  signOut?: () => void;
  /** Sign in, for a reader who is not signed in. */
  signIn?: () => void;
}

/** One action's row: its glyph and its label, choosing what it does. */
function actionRow(
  id: string,
  title: string,
  glyph: ReactNode,
  onChoose: () => void,
): PanelRow {
  return { id: "action:" + id, title, glyph, onChoose };
}

/**
 * A row that leaves for the site, as the account menu's Docs and Changelog
 * do: a link in this tab, or a new tab with Meta or Control.
 */
function siteRow(id: string, title: string, href: string): PanelRow {
  return {
    id: "action:" + id,
    title,
    glyph: <Icon name="external" />,
    href,
    onFollow: () => window.location.assign(href),
  };
}

/** The actions of This thread that the viewer offers. */
function threadActions(
  input: PaletteActionInput,
  copied: (copied: boolean) => void,
): PanelRow[] {
  const rows: PanelRow[] = [];
  if (input.newThread)
    rows.push(
      actionRow(
        "new-thread",
        threadCopy.add,
        <Icon name="start" />,
        input.newThread,
      ),
    );
  if (input.share)
    rows.push(actionRow("share", "Share", <ShareGlyph />, input.share));
  const copyLink = input.copyLink;
  if (copyLink)
    rows.push(
      actionRow("copy-link", "Copy link", <Glyph shape={Copy} />, () => {
        void copyLink().then(copied);
      }),
    );
  if (input.view === "changes")
    rows.push(
      actionRow("view", "Show all screens", <Glyph shape={GitCompare} />, () =>
        input.onView("all"),
      ),
    );
  else if (input.comparable)
    rows.push(
      actionRow("view", "Show changes only", <Glyph shape={GitCompare} />, () =>
        input.onView("changes"),
      ),
    );
  return rows;
}

/** The actions of Project, which only a signed-in reader has. */
function projectActions(input: PaletteActionInput): PanelRow[] {
  const rows: PanelRow[] = [];
  if (input.projects)
    rows.push(
      actionRow(
        "switch-project",
        "Switch project",
        <Icon name="project" />,
        input.projects,
      ),
    );
  if (input.settings)
    rows.push(
      actionRow(
        "settings",
        "Settings",
        <Icon name="settings" />,
        input.settings,
      ),
    );
  return rows;
}

/** The actions of Account, which end with Sign out or Sign in. */
function accountActions(input: PaletteActionInput): PanelRow[] {
  const dark = input.scheme === "dark";
  const rows = [
    actionRow(
      "theme",
      dark ? "Switch to light theme" : "Switch to dark theme",
      <Glyph shape={dark ? Sun : Moon} />,
      () => input.onTheme(dark ? "light" : "dark"),
    ),
    siteRow("docs", "Docs", site.docs),
    siteRow("changelog", "Changelog", site.changelog),
  ];
  if (input.feedback)
    rows.push(
      actionRow(
        "feedback",
        feedbackCopy.title,
        <AgentIcon name="message" />,
        input.feedback,
      ),
    );
  if (input.signOut)
    rows.push(
      actionRow("sign-out", "Sign out", <Icon name="signOut" />, input.signOut),
    );
  if (input.signIn)
    rows.push(
      actionRow("sign-in", "Sign in", <Icon name="account" />, input.signIn),
    );
  return rows;
}

/**
 * The viewer's actions, in groups: This thread, Project and Account. Each
 * does what the same control of the viewer does, and shows only where the
 * viewer offers that control. Send feedback has no other control. `copied`
 * says whether Copy link copied.
 */
export function paletteActions(
  input: PaletteActionInput,
  copied: (copied: boolean) => void = () => undefined,
): ListGroup[] {
  return [
    { label: "This thread", rows: threadActions(input, copied) },
    { label: "Project", rows: projectActions(input) },
    { label: "Account", rows: accountActions(input) },
  ];
}

/** The groups' actions whose label holds the search. */
export function matchingActions(
  groups: readonly ListGroup[],
  query: string,
): ListGroup[] {
  return groups.map((group) => ({
    ...group,
    rows: matching(group.rows, query),
  }));
}

/** The command palette's Actions tab, with the keys of `SearchList`. */
export function ActionsTab({
  actions,
  query,
  onQuery,
  field,
}: {
  actions: readonly ListGroup[];
  query: string;
  onQuery: (next: string) => void;
  field: ListField;
}) {
  return (
    <SearchList
      field={field}
      query={query}
      onQuery={onQuery}
      groups={matchingActions(actions, query)}
      listName="Actions"
    >
      {({ listbox, rows }) =>
        rows > 0 ? (
          listbox
        ) : (
          <StateMessage title={paletteNoMatch.actions.title}>
            {paletteNoMatch.actions.line}
          </StateMessage>
        )
      }
    </SearchList>
  );
}
